# Extension: does the effect of VK on protests differ by city size?
#
# IV regressions as in Table II, column (4) (all controls + 2003 election results, standard errors
# clustered by region), with log VK users interacted with city size. The interaction is instrumented
# with the instrument (log SPbSU students, Durov's cohort) times city size.
#   A) continuous: city size = log population, centred at its mean
#   B) split: cities above vs below the median population
# Writes data/heterogeneity.json for the website (Extension section).
#
# Usage, from the repository folder:  Rscript R/heterogeneity.R
# then rebuild the data bundle:        Rscript R/export_for_website.R  (or only its bundle step)

suppressMessages({
  library(haven); library(sandwich); library(lmtest); library(jsonlite)
  if (requireNamespace("ivreg", quietly = TRUE)) library(ivreg) else library(AER)
})

data <- read_dta("data/raw/socialmedia_data_main.dta")
mk <- function(v) as.matrix(data[, v])
data$pop_control   <- mk(c("pop", "pop_2", "pop_3", "pop_4", "pop_5"))
data$age_control   <- mk(c("lA20_24_y2010", "lA25_29_y2010", "lA30_34_y2010", "lA35_39_y2010",
                           "lA40_44_y2010", "lA45_49_y2010", "lA50_more_y2010"))
data$educ_control  <- mk(c("he2010_A20_24", "he2010_A25_29", "he2010_A30_34", "he2010_A35_39",
                           "he2010_A40_44", "he2010_A45_49", "he2010_A50_more"))
data$other_control <- mk(c("University_exists", "ip_2011", "logok2014", "ef2010"))
data$elect_03      <- mk(c("yabloko_03", "communists_03", "statusquo_03", "ldpr_03", "turnout_03"))
controls <- "logspbsu1 + logspbsu3 + ac + disttopiter + disttomoscow + city2 + logwage11 + other_control + pop_control + age_control + educ_control + educ2002 + elect_03"
vc <- function(m, type) vcovCL(m, cluster = data$okato_reg, type = type)

data$lpop_c <- data$logpop - mean(data$logpop)
data$big    <- as.numeric(data$pop > median(data$pop))
data$vk_lp  <- data$logvk * data$lpop_c;  data$z_lp  <- data$logspbsu2 * data$lpop_c
data$vk_big <- data$logvk * data$big;     data$z_big <- data$logspbsu2 * data$big

fit <- function(y, inter, zint, mod) {
  f <- as.formula(paste(y, "~ logvk +", inter, "+", mod, "+", controls, "| logspbsu2 +", zint, "+", mod, "+", controls))
  m <- ivreg(f, data = data)
  V <- vc(m, "HC0")[c("logvk", inter), c("logvk", inter)]
  fs <- lm(as.formula(paste(inter, "~ logspbsu2 +", zint, "+", mod, "+", controls)), data = data)
  list(b = unname(coef(m)[c("logvk", inter)]), V = unname(V),
       fs_t = unname(coef(fs)[zint] / sqrt(diag(vc(fs, "HC1")))[zint]))
}

out <- list(
  spec = "Table II, column (4): all controls + 2003 election results; SE clustered by region",
  mean_logpop = mean(data$logpop), median_pop = median(data$pop) * 1000,
  pop_range = range(data$pop) * 1000,
  cities = lapply(seq_len(nrow(data)), function(i) list(p = data$pop[i] * 1000, d = data$dumprot[i])),
  n = list(small = sum(data$big == 0), big = sum(data$big == 1),
           small_protests = sum(data$dumprot[data$big == 0]), big_protests = sum(data$dumprot[data$big == 1])),
  outcomes = lapply(c(dumprot = "dumprot", logprot = "logprot"), function(y) list(
    continuous = fit(y, "vk_lp", "z_lp", "lpop_c"),
    split = fit(y, "vk_big", "z_big", "big")
  ))
)
write_json(out, "data/heterogeneity.json", auto_unbox = TRUE, digits = 8)
message("Wrote data/heterogeneity.json")
for (y in names(out$outcomes)) {
  s <- out$outcomes[[y]]$split; cnt <- out$outcomes[[y]]$continuous
  message(sprintf("%s: small %.3f [%.3f], big %.3f [%.3f], difference p = %.3f | continuous slope %.3f [%.3f]; first-stage t %.1f",
    y, s$b[1], sqrt(s$V[1, 1]), sum(s$b), sqrt(sum(s$V)), 2 * pnorm(-abs(s$b[2] / sqrt(s$V[2, 2]))),
    cnt$b[2], sqrt(cnt$V[2, 2]), cnt$fs_t))
}
