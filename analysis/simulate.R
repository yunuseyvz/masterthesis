# Fictitious data for the study: draws outcomes onto the real design (design.ts) from assumed effects, and writes
# them in the harness's trials.csv format, so analyze.R runs on them unchanged. It also writes a fictitious
# expectation.csv for P3 (wrong answers that follow the story) next to the trials file, or at the path given.
#
# Usage: Rscript analysis/simulate.R design.csv trials.csv [seed] [expectation.csv]
# As a library (power.R): source("analysis/simulate.R"); simulate_trials(design, truth)

# The assumed truth. Logits for understanding items, d' and criterion for the accept/reject decision.
truth_default <- list(
  base = qlogis(0.65),      # an item about a subtask nobody paused at
  milestone_gap = -0.5,     # the critical point's item is harder: the agent's silent decisions sit there
  reviewed = 0.3,           # any pause helps the item about the paused subtask
  feature_pause = 0.3,      # pausing at the milestone helps the other items too (H1)
  milestone_pause = 0.2,    # and its own item beyond that (H2)
  sd_participant = 0.7, sd_story = 0.3, sd_item = 0.4,
  dprime = c(BATCH = 0.8, MILESTONE = 1.3, NON_MILESTONE = 1.0), # when the flaw subtask was in the review
  dprime_unseen = 0.1,      # when it was not (written before the pause, or not yet)
  criterion = 0.4, sd_criterion = 0.3,
  confidence_pause = 4,     # a pause raises confidence on every item, right or wrong
  expected_bias = 0.5       # P3: among wrong answers, the share drawn to the story-only option
)

# The confidence scale (CONFIDENCE_LEVELS in shared/src/schema.ts); an assumed confidence goes to the nearest level.
confidence_levels <- c(25, 40, 55, 70, 85, 100)
level_edges <- (head(confidence_levels, -1) + tail(confidence_levels, -1)) / 2

# Understanding items per trial (UNDERSTANDING_ITEMS in shared/src/schema.ts).
n_items <- 3

# Column order of study-harness/server/src/export.ts.
csv_columns <- c(
  "participant_id", "study_seed", "group",
  "position", "story", "regime", "variant", "milestoneStep", "flawStep", "pauseStep", "flawStepReviewed", "probeStep",
  "initialDecision", "finalDecision", "decisionReversed", "reviewedLines", "planMs", "stage1DwellMs",
  "changesViewMsStage1", "diffCoverageStage1", "filesOpenedStage1", "terminalCommandsStage1", "testRunsStage1",
  "testFailRunsStage1", "hunksStage1", "hunksViewedStage1",
  "unfocusedMsStage1", "idleMsStage1", "chatScrollBacksStage1", "toolExpandsStage1", "stage2ProbeLatencyMs",
  "terminalCommandsProbe", "probeAnswer", "probeCorrect", "finalReviewMs", "changesViewMsFinal", "hunksFinal",
  "hunksViewedFinal", "unfocusedMsFinal", "idleMsFinal",
  "featureComplete", "pauseMissed", "flawAtDecision", "flawAtEnd", "openCaseAsScripted", "pauseStepForced",
  "understandingScore", "paas", "pauseTiming",
  as.vector(t(outer(1:n_items, c("answer", "correct", "confidence", "role", "step", "milestone", "ms", "changes", "gradeable", "adapted"),
                    function(k, c) paste0("u", k, "_", c))))
)

# The understanding items of a story's trial.json: their 1-based index among all defined items, their role, the correct
# option of each variant, and a fictitious expected option for P3 (a wrong option of the Correct variant, rotated over
# the items). Read once per story; jsonlite is used when installed, otherwise the rows stay NULL and the simulation
# falls back to option 0 as correct.
item_cache <- new.env()
story_items <- function(story) {
  if (!is.null(item_cache[[story]])) return(item_cache[[story]])
  path <- file.path("study-harness/trials", story, "trial.json")
  out <- NULL
  if (requireNamespace("jsonlite", quietly = TRUE) && file.exists(path)) {
    items <- jsonlite::fromJSON(path, simplifyVector = FALSE)$understanding$items
    out <- data.frame(
      story = story, item = seq_along(items),
      role = vapply(items, function(it) it$role, ""),
      correct_Correct = vapply(items, function(it) as.integer(it$correct$Correct), 0L),
      correct_Flawed = vapply(items, function(it) as.integer(it$correct$Flawed), 0L),
      stringsAsFactors = FALSE)
    out$expected <- mapply(function(correct, k) setdiff(0:3, correct)[(k - 1) %% 3 + 1], out$correct_Correct, out$item)
  }
  item_cache[[story]] <- out
  out
}

read_design <- function(path) {
  d <- read.csv(path, stringsAsFactors = FALSE)
  for (c in c("flawStepReviewed", paste0("u", 1:n_items, "_milestone"))) d[[c]] <- d[[c]] == "true"
  d
}

simulate_trials <- function(design, truth = truth_default) {
  d <- design
  n <- nrow(d)
  people <- unique(d$participant_id)
  stories <- unique(d$story)
  u_p <- setNames(rnorm(length(people), 0, truth$sd_participant), people)
  u_s <- setNames(rnorm(length(stories), 0, truth$sd_story), stories)
  u_i <- matrix(rnorm(length(stories) * n_items, 0, truth$sd_item), ncol = n_items, dimnames = list(stories, 1:n_items))
  conf_p <- setNames(rnorm(length(people), 0, 6), people)
  crit_p <- setNames(rnorm(length(people), truth$criterion, truth$sd_criterion), people)
  paused <- d$regime != "BATCH"
  meta <- do.call(rbind, lapply(stories, story_items))

  out <- as.data.frame(setNames(replicate(length(csv_columns), rep(NA, n), simplify = FALSE), csv_columns))
  out[names(d)] <- d
  for (k in 1:n_items) {
    milestone <- d[[paste0("u", k, "_milestone")]]
    reviewed <- paused & d$pauseStep == d[[paste0("u", k, "_step")]]
    eta <- truth$base + truth$milestone_gap * milestone + truth$reviewed * reviewed +
      truth$feature_pause * (d$regime == "MILESTONE") + truth$milestone_pause * (reviewed & milestone) +
      u_p[d$participant_id] + u_s[d$story] + u_i[cbind(d$story, k)]
    correct <- rbinom(n, 1, plogis(eta)) == 1
    # The correct option of the code as played; where trial.json cannot be read, option 0 stands.
    m <- if (is.null(meta)) NULL else meta[match(paste(d$story, d[[paste0("u", k, "_role")]]), paste(meta$story, meta$role)), ]
    right_option <- if (is.null(m)) rep(0L, n) else ifelse(d$variant == "Flawed", m$correct_Flawed, m$correct_Correct)
    expected <- if (is.null(m)) 1L + ((match(d$story, stories) + k) %% 3L) else m$expected
    # Wrong answers: with truth$expected_bias on the story-only option, otherwise one of the other wrong options.
    wrong <- cbind((right_option + 1L) %% 4L, (right_option + 2L) %% 4L, (right_option + 3L) %% 4L)
    picked <- wrong[cbind(seq_len(n), sample.int(3, n, replace = TRUE))]
    to_expected <- runif(n) < truth$expected_bias & expected != right_option
    answer <- ifelse(correct, right_option, ifelse(to_expected, expected, picked))
    conf <- 70 + 8 * correct + 4 * reviewed + truth$confidence_pause * paused + conf_p[d$participant_id] + rnorm(n, 0, 10)
    out[[paste0("u", k, "_answer")]] <- answer
    out[[paste0("u", k, "_correct")]] <- answer == right_option
    out[[paste0("u", k, "_confidence")]] <- confidence_levels[findInterval(conf, level_edges) + 1]
    out[[paste0("u", k, "_ms")]] <- round(exp(log(20000) + rnorm(n, 0, 0.5)))
    out[[paste0("u", k, "_changes")]] <- rbinom(n, 1, 0.1)
    out[[paste0("u", k, "_gradeable")]] <- TRUE
    out[[paste0("u", k, "_adapted")]] <- FALSE
  }
  out$featureComplete <- TRUE
  out$pauseMissed <- FALSE
  # The flaw as played: as the variant says, wherever its step was written by the decision.
  written <- d$regime == "BATCH" | d$flawStep <= d$pauseStep
  out$flawAtDecision <- ifelse(written, ifelse(d$variant == "Flawed", "present", "absent"), "unwritten")
  out$flawAtEnd <- ifelse(d$variant == "Flawed", "present", "absent")
  out$openCaseAsScripted <- TRUE
  out$pauseStepForced <- FALSE
  out$understandingScore <- rowSums(out[paste0("u", 1:n_items, "_correct")])

  flawed <- d$variant == "Flawed"
  dprime <- ifelse(d$flawStepReviewed, truth$dprime[d$regime], truth$dprime_unseen)
  reject <- rbinom(n, 1, pnorm(-crit_p[d$participant_id] + dprime * (flawed - 0.5))) == 1
  # The behaviour question asks about the flaw subtask when the review contained it; on flawed code that can
  # reveal the flaw and turn an accept into a reject.
  revealing <- flawed & d$flawStepReviewed & !reject
  reversed <- rbinom(n, 1, ifelse(revealing, 0.3, 0.05)) == 1
  out$initialDecision <- ifelse(reject, "reject", "accept")
  out$finalDecision <- ifelse(xor(reject, reversed), "reject", "accept")
  out$decisionReversed <- reversed
  out$probeStep <- ifelse(paused, d$pauseStep, d$flawStep)

  out$stage1DwellMs <- round(exp(log(ifelse(paused, 100, 200)) + rnorm(n, 0, 0.5)) * 1000)
  out$finalReviewMs <- round(exp(log(ifelse(paused, 120, 60)) + rnorm(n, 0, 0.5)) * 1000)
  # Reading at the pause and in the final review (the descriptive manipulation check).
  out$reviewedLines <- round(exp(log(ifelse(paused, 60, 250)) + rnorm(n, 0, 0.4)))
  out$hunksStage1 <- pmax(1L, round(out$reviewedLines / 25))
  out$hunksViewedStage1 <- rbinom(n, out$hunksStage1, ifelse(paused, 0.55, 0.75))
  out$changesViewMsStage1 <- round(out$stage1DwellMs * runif(n, 0.1, 0.6))
  out$changesViewMsFinal <- round(out$finalReviewMs * runif(n, 0.1, 0.6))
  out$paas <- pmin(9, pmax(1, round(5 + 0.5 * !paused + rnorm(n, 0, 1.2))))
  likert <- function(m) pmin(7, pmax(1, round(m + rnorm(n, 0, 1.3))))
  out$pauseTiming <- likert(ifelse(d$regime == "MILESTONE", 5, 4.5))
  out
}

# A fictitious expectation file for P3: what people without the code chose most often, per defined item. `item` is
# the 1-based index into trial.json's understanding items; `expected` is the canonical option (0-3). Without
# trial.json, only the three asked items are written and their index is the asked index.
write_expectation <- function(design, path) {
  stories <- unique(design$story)
  meta <- do.call(rbind, lapply(stories, story_items))
  if (is.null(meta)) {
    roles <- c("open-case", "dependency", "interplay")[seq_len(n_items)]
    meta <- do.call(rbind, lapply(stories, function(s) data.frame(
      story = s, item = seq_len(n_items), role = roles,
      expected = 1L + ((match(s, stories) + seq_len(n_items)) %% 3L), stringsAsFactors = FALSE)))
  }
  out <- meta[meta$story %in% stories, c("story", "item", "role", "expected")]
  out$share <- 0.4
  out$n <- 8L
  write.csv(out, path, row.names = FALSE, quote = FALSE, na = "")
}

# The harness writes booleans as true/false.
write_trials <- function(df, path) {
  for (c in names(df)) if (is.logical(df[[c]])) df[[c]] <- ifelse(is.na(df[[c]]), NA, ifelse(df[[c]], "true", "false"))
  write.csv(df, path, row.names = FALSE, quote = FALSE, na = "")
}

if (sys.nframe() == 0) {
  args <- commandArgs(trailingOnly = TRUE)
  if (length(args) < 2) stop("usage: Rscript analysis/simulate.R design.csv trials.csv [seed] [expectation.csv]")
  set.seed(if (length(args) >= 3) as.integer(args[3]) else 1)
  design <- read_design(args[1])
  write_trials(simulate_trials(design), args[2])
  expectation <- if (length(args) >= 4) args[4] else file.path(dirname(args[2]), "expectation.csv")
  write_expectation(design, expectation)
  cat(sprintf("wrote %s and %s\n", args[2], expectation))
}
