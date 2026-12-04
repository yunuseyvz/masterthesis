# Power by simulation: many fictitious studies under assumed effects, each analysed as planned (analyze.R).
#
# Usage: Rscript analysis/power.R [simulations per scenario] [N,N,...]
# Needs design files from design.ts: analysis/scenario/design-<N>.csv (written if missing or from before probeStep).
suppressPackageStartupMessages(library(parallel))
source("analysis/simulate.R")
source("analysis/analyze.R")

args <- commandArgs(trailingOnly = TRUE)
nsim <- if (length(args) >= 1) as.integer(args[1]) else 200
sizes <- if (length(args) >= 2) as.integer(strsplit(args[2], ",")[[1]]) else c(30, 36)

# What a MILESTONE pause adds, in log-odds: key on the builds-on item (H1), decision on the critical-point item
# beyond reviewed (H2), combination on the combination item. `reviewed` is common to every pause. The d' are as in
# truth_default except where a scenario turns them off; H3 is descriptive and not in this table.
scenarios <- list(
  "none"   = modifyList(truth_default, list(reviewed = 0, key = 0, decision = 0, combination = 0, reveal = 0,
                                            dprime = c(BATCH = 1, MILESTONE = 1, NON_MILESTONE = 1))),
  "small"  = modifyList(truth_default, list(key = 0.25)),
  "medium" = truth_default,
  "large"  = modifyList(truth_default, list(key = 0.6)),
  # As large as the old plan assumed for the critical-point item at MILESTONE (reviewed + feature + milestone pause).
  "as old H2" = modifyList(truth_default, list(key = 0.8)),
  # Only having seen the code helps: NON_MILESTONE's pause shows the builds-on code in 3.5 of 6 features, MILESTONE
  # never. Shows what H1b gives with no key, and what the beyond-seen fit takes out. Last, so the seeds of the others stay.
  "seen only" = modifyList(truth_default, list(key = 0, decision = 0, combination = 0, reviewed = 0.3))
)

one <- function(design, truth) {
  path <- tempfile(fileext = ".csv")
  write_trials(simulate_trials(design, truth), path)
  d <- read_trials(path)
  unlink(path)
  items <- items_long(d)
  # H1 is primary: the regime contrasts on the builds-on item.
  m1 <- tryCatch(suppressMessages(fit_items(items, "dependency")), error = function(e) NULL)
  p1 <- if (is.null(m1)) c(NA, NA) else regime_contrasts(m1)$p_holm
  # H2 is the prerequisite: the same contrasts on the critical-point item.
  m2 <- tryCatch(suppressMessages(fit_items(items, "open-case")), error = function(e) NULL)
  p2 <- if (is.null(m2)) c(NA, NA) else regime_contrasts(m2)$p_holm
  # The combination question is exploratory: its equivalence test lets a null be read.
  m3 <- tryCatch(suppressMessages(fit_items(items, "interplay")), error = function(e) NULL)
  pe <- if (is.null(m3)) NA else equivalence(m3)$p_tost[2]
  # H1b beyond having seen the code: pause regimes only, builds-on item, unadjusted.
  pb <- tryCatch(beyond_seen_contrast(suppressMessages(fit_beyond_seen(items)))$p[1], error = function(e) NA)
  c(h1_batch = p1[1], h1_non = p1[2], h1_beyond = pb, h2_batch = p2[1], h2_non = p2[2], comb_equiv = pe)
}

rows <- list()
for (n in sizes) {
  f <- sprintf("analysis/scenario/design-%d.csv", n)
  # A design from before the probeStep column: regenerate it.
  header <- if (file.exists(f)) readLines(f, n = 1) else character()
  if (length(header) == 0 || !grepl("probeStep", header[1], fixed = TRUE)) system2("npx", c("tsx", "analysis/design.ts", n), stdout = f)
  design <- read_design(f)
  for (name in names(scenarios)) {
    RNGkind("L'Ecuyer-CMRG"); set.seed(n * 1000 + match(name, names(scenarios)))
    p <- do.call(rbind, mclapply(seq_len(nsim), function(i) suppressWarnings(one(design, scenarios[[name]])),
                                 mc.cores = detectCores(), mc.set.seed = TRUE))
    sig <- colMeans(p < 0.05, na.rm = TRUE)
    rows[[length(rows) + 1]] <- data.frame(
      N = n, effect = name,
      `H1 M vs B` = sig["h1_batch"], `H1 M vs N` = sig["h1_non"],
      `H1 both` = mean(p[, "h1_batch"] < 0.05 & p[, "h1_non"] < 0.05, na.rm = TRUE),
      `H1 beyond seen` = sig["h1_beyond"],
      `H2 M vs B` = sig["h2_batch"], `H2 M vs N` = sig["h2_non"],
      `combination equivalent` = sig["comb_equiv"],
      failed = sum(is.na(p[, 1])), check.names = FALSE, row.names = NULL)
    cat(sprintf("N=%d %s done\n", n, name), file = stderr())
  }
}
res <- do.call(rbind, rows)
res[3:9] <- lapply(res[3:9], function(x) sprintf("%.0f %%", 100 * x))
cat(sprintf("Power (share of %d simulated studies with p < .05: Holm within each hypothesis; H1 primary on the builds-on item, H2 on the critical-point item; H1 beyond seen unadjusted; combination equivalent: the equivalence test)\n\n", nsim))
print(res, row.names = FALSE)
