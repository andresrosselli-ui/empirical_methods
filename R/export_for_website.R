# Export replication results for the website.
#
# Runs the R code in R/Replication_code.Rmd (unchanged) and writes:
#   data/tables/*.json        regression tables shown in the "Results" section
#   data/tables/index.json    list of tables (tabs on the website)
#   data/cities.geojson       one point per city, used by the map
#
# Usage: from the repository folder, run
#   Rscript R/export_for_website.R
# The data file must be at data/raw/socialmedia_data_main.dta.

library(jsonlite)
library(knitr)

repo <- normalizePath(".")
stopifnot(file.exists(file.path(repo, "R/Replication_code.Rmd")))

# --- 1. Extract the R code from the notebook --------------------------------------------
code_file <- tempfile(fileext = ".R")
invisible(purl(file.path(repo, "R/Replication_code.Rmd"), output = code_file, quiet = TRUE))
code <- readLines(code_file)

# The notebook was written for one laptop; adapt the few machine-specific lines.
code <- code[!grepl("^\\s*setwd\\(", code)]                 # use the repo folder instead
code <- code[!grepl("write\\.csv\\(", code)]                 # no need to write a CSV copy
code <- sub('read_dta\\("socialmedia_data_main.dta"\\)',
            'read_dta("data/raw/socialmedia_data_main.dta")', code)
# The 'ivreg' package and AER::ivreg are the same estimator (ivreg was split out of AER).
code <- sub("^library\\(ivreg\\)",
            "if (requireNamespace('ivreg', quietly = TRUE)) library(ivreg) else library(AER)", code)
# fixest is loaded but not used.
code <- sub("^library\\(fixest\\)", "invisible(requireNamespace('fixest', quietly = TRUE))", code)

setwd(repo)
message("Running replication code (the weak-IV confidence intervals take a minute)...")
exec_env <- globalenv()
invisible(capture.output(eval(parse(text = code), envir = exec_env)))

# --- 2. Write tables --------------------------------------------------------------------
dir.create("data/tables", showWarnings = FALSE, recursive = TRUE)

write_table <- function(df, file, title, notes, header_groups = NULL) {
  spec <- list(
    title = title,
    columns = names(df),
    body = unname(lapply(seq_len(nrow(df)), function(i) unname(as.character(unlist(df[i, ]))))),
    notes = notes
  )
  if (!is.null(header_groups)) spec$header_groups <- header_groups
  write_json(spec, file.path("data/tables", file), auto_unbox = TRUE, pretty = TRUE)
}

iv_ols_groups <- list(list(label = "", span = 1),
                      list(label = "IV", span = 4),
                      list(label = "OLS", span = 4))
se_note <- paste("Standard errors clustered at the region level in brackets.",
                 "Columns (1)-(4): IV, instrumenting log VK users with log SPbSU students",
                 "from the VK founder's cohort; columns (5)-(8): OLS.")

tabs <- list()

write_table(table_I, "table1.json",
            "Table I. Determinants of VK penetration in 2011 (first stage)",
            paste("Dependent variable: log (number of VK users), June 2011.",
                  "Standard errors clustered at the region level in brackets."))
tabs[[length(tabs) + 1]] <- list(file = "table1.json", tab = "Table I: First stage")

write_table(table_IIA, "table2a.json",
            "Table II, Panel A. Probability of protests, December 2011",
            paste("Dependent variable: indicator for a protest in the city.", se_note), iv_ols_groups)
tabs[[length(tabs) + 1]] <- list(file = "table2a.json", tab = "Table II A: Protest occurrence")

write_table(table_IIB, "table2b.json",
            "Table II, Panel B. Log number of protesters, December 2011",
            paste("Dependent variable: log (number of protesters).", se_note), iv_ols_groups)
tabs[[length(tabs) + 1]] <- list(file = "table2b.json", tab = "Table II B: Number of protesters")

for (i in seq_along(tables_III)) {
  name <- names(tables_III)[i]
  file <- sprintf("table3_%d.json", i)
  write_table(tables_III[[i]], file,
              paste("Table III. Vote share for", name),
              paste("Regressions weighted by log population.", se_note), iv_ols_groups)
  tabs[[length(tabs) + 1]] <- list(file = file, tab = paste("Table III:", name))
}

write_json(list(tables = tabs), "data/tables/index.json", auto_unbox = TRUE, pretty = TRUE)

# --- 3. Write map data ------------------------------------------------------------------
# Coordinates: lon_dec/lat_dec are "degrees.minutes" (40.32 = 40 deg 32 min), not decimals, so we
# rebuild them from lon_degree/lon_minutes. For longitudes >= 100 deg the dataset lost the last
# digit of the degrees (Yakutsk 129 deg 44 min is stored as 12 deg 44 min). Full degrees for those
# cities, keyed by OKATO code, are filled in by hand below (the stored minutes are kept).
lon_full_degrees <- c(
  "05401" = 131, "05403" = 133, "05405" = 132, "05407" = 135, "05408" = 133, "05411" = 133,  # Primorsky
  "05414" = 132, "05417" = 133, "05420" = 132, "05423" = 131, "05506" = 132, "05547" = 132,
  "08401" = 135, "08403" = 136, "08409" = 137, "08414" = 140, "08418" = 140,                 # Khabarovsk
  "10401" = 127, "10410" = 128, "10412" = 127, "10420" = 129, "10430" = 128, "10432" = 124,  # Amur
  "10440" = 127,
  "25401" = 104, "25405" = 103, "25414" = 101, "25420" = 102, "25426" = 102, "25432" = 100,  # Irkutsk
  "25436" = 103, "25438" = 102, "25440" = 105, "25445" = 103, "25450" = 104,
  "25204503" = 101, "25226501" = 104,
  "30401" = 158, "30402" = 158, "30535" = 158,                                               # Kamchatka
  "44401" = 150,                                                                             # Magadan
  "64401" = 142, "64415" = 142, "64420" = 141, "64425" = 142, "64430" = 143, "64440" = 142,  # Sakhalin
  "76401" = 113, "76209501" = 115, "76221501" = 118, "76236501" = 108,                       # Zabaykalsky
  "81401" = 107, "81420" = 109,                                                              # Buryatia
  "98401" = 129, "98227501" = 114,                                                           # Yakutia
  "99401" = 132                                                                              # Jewish AO
)
okato <- as.character(data$OKATO)
lon_deg <- as.numeric(data$lon_degree)
fix <- okato %in% names(lon_full_degrees)
lon_deg[fix] <- lon_full_degrees[okato[fix]]
data$lon_map <- lon_deg + as.numeric(data$lon_minutes) / 60
data$lat_map <- as.numeric(data$lat_degree) + as.numeric(data$lat_minutes) / 60
stopif_far <- data$lon_map < 19 | data$lon_map > 180
if (any(stopif_far)) warning("Implausible longitudes for: ", paste(data$city_name_eng[stopif_far], collapse = ", "))

map_vars <- c("vk_share", "logvk", "dumprot", "n_ave", "logprot", "pop")
features <- lapply(seq_len(nrow(data)), function(i) {
  props <- c(list(city = as.character(data$city_name_eng[i])),
             lapply(setNames(map_vars, map_vars), function(v) unname(round(as.numeric(data[[v]][i]), 4))))
  list(type = "Feature",
       geometry = list(type = "Point",
                       coordinates = c(round(data$lon_map[i], 3), round(data$lat_map[i], 3))),
       properties = props)
})
write_json(list(type = "FeatureCollection", features = features),
           "data/cities.geojson", auto_unbox = TRUE, digits = NA)

message("Done: wrote ", length(tabs), " tables and ", length(features), " cities.")
