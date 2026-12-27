# Materials atlas: sorting into public and local (2026-12-26)

Decisions (Wentao, 2026-12-26): educational open-access site, publish as much as possible, following the practice of refractiveindex.info (numbers in our own tables, original cited per entry). Weis and Gaylord, Corning and NSRDS-NBS 16 public; Heraeus local. Relayed by the coordinator: NIST reference data, Rogers and the thesis curve points public as well.

## Result
- 1974 rows: 1945 public, 29 local (Heraeus sheet reproduced by UQG, with one curve). A first split of the same day held 220 rows back; 191 were moved back.
- Every row and curve file compared with the backup made before the first split: each is on exactly one side; only `note` cells differ.
- Checker: public 245 files, 1945 rows, 0 errors, 309 warnings, with and without the local set; local 3 files, 29 rows, 0 errors. Materials tests 64 of 64, tsc clean; drafts together with the curated files 41 of 41 valid.
- Local set: second copy on this machine, checksums verified; the folder used is not synced by iCloud (Finder setting off, items not ubiquitous).
- Ignore rule in `.git/info/exclude` only. Line for `.gitignore`: `/materials-private/`
- Copy marks and internal remarks removed from the public tables, five drafts plus the AlN draft, `linbo3-congruent.yaml` and `litao3.yaml` (before the freeze of `materials/*.yaml`).

## Terms the sources state (facts, for the record)
NIST: "None of our SRD may be reproduced, stored in a retrieval system or transmitted, in any form or by any means [...] without prior permission" (nist.gov/srd/public-law). Rogers: "no right to copy, download, display, perform, reproduce, distribute" beyond personal use (rogerscorp.com/terms-of-use). Delft thesis: "No part of this publication may be reproduced [...] without the prior written permission of the author". Corning site: no material "may be copied, reproduced, republished" (corning.com legal notices). UQG: "No part of any such drawing, specification or literature shall be reproduced without prior written consent of the Company".

## Keep uncommitted until edited
Texts that quote Heraeus values: `AUDIT-sio2.md` (section 1 item 4, loss tangent; table row F cp--005). No other audit or draft text was found by a search for the name.

## Citation fixes for the curated files (frozen, not edited)
- Name of a sibling project's file in `read` or `via` instead of the reading of the original: silicon, copper, aluminum, gold, nickel, fused-silica, sac305, sio2-thermal-oxide.
- "local copy", internal paths or `cache/` paths in `read`: abf-gl102, aluminum, germanium, nickel, sic-4h, silicon, tungsten. Neutral wording: "version of record read".
- `pzt-4.yaml`, source boucher1981: no DOI or link.
- All entries from Li 1980, Ho 1972, JANAF and Swenson name the original with a link; no citation is missing there.
- `packages/materials/src/rii.ts` writes "RIGHTS:" into two source notes on a new import; the tables now say "origin of the data:".

## Licence pages read (2026-12-26)
nist.gov/srd/public-law, rogerscorp.com/terms-of-use, corning.com legal notices, uqgoptics.com terms, refractiveindex.info/about, arxiv.org non-exclusive licence, creativecommons.org BY-NC-ND 4.0, korth.de imprint, ioffe.ru NSM introduction, MIT 6.777 property database. Not obtained: Henkel terms (404), Heraeus legal notice (404).

## Per source
Columns: rows held; of these with a figure locator or figure reading, fitted, quoted from another work; curves (points); licence as recorded; class.

| Table | Source | Rows | Figure | Fitted | Quoted | Curves | Licence | Class |
|---|---|---|---|---|---|---|---|---|
| aln | tsubouchi1985 | 19 | 0 | 16 | 3 | 0 (0) | N/A | 19 public |
| aln | milyutin2011 | 2 | 0 | 0 | 0 | 0 (0) | N/A | 2 public |
| aln | urban2021 | 37 | 0 | 15 | 37 | 0 (0) | N/A | 37 public |
| aln | nagakubo2015 | 4 | 0 | 0 | 0 | 0 (0) | N/A | 4 public |
| aln | riobo2010 | 4 | 0 | 0 | 0 | 0 (0) | N/A | 4 public |
| aln | ioffe-aln | 2 | 0 | 0 | 2 | 0 (0) | N/A | 2 public |
| aln | dubois1999 | 3 | 0 | 1 | 0 | 0 (0) | N/A | 3 public |
| aln | yarar2016 | 4 | 0 | 0 | 0 | 0 (0) | N/A | 4 public |
| aln | kroncke2008 | 4 | 0 | 4 | 0 | 0 (0) | N/A | 4 public |
| aln | song2022 | 19 | 0 | 19 | 0 | 0 (0) | N/A | 19 public |
| aln | vaziri2025 | 2 | 0 | 0 | 0 | 0 (0) | N/A | 2 public |
| aln | guo2026 | 2 | 0 | 0 | 0 | 0 (0) | N/A | 2 public |
| aln | angeles2023 | 3 | 0 | 3 | 0 | 0 (0) | CC BY 4.0 | 3 public |
| aln | cheng2020 | 1 | 0 | 1 | 0 | 0 (0) | N/A | 1 public |
| aln | belkerk2012 | 1 | 0 | 0 | 0 | 0 (0) | N/A | 1 public |
| copper-plated | read2004a | 13 | 1 | 0 | 0 | 1 (13) | US government work, not subject to copyright in the USA | 13 public |
| copper-plated | read2004b | 11 | 0 | 0 | 0 | 0 (0) | US government work, not subject to copyright in the USA | 11 public |
| copper-plated | li2020 | 12 | 12 | 0 | 0 | 6 (100) | CC BY 4.0 | 12 public |
| copper-plated | gan2005 | 1 | 0 | 1 | 0 | 1 (6) | AIP copyright; numbers cited only | 1 public |
| copper-plated | gan2006 | 10 | 0 | 10 | 0 | 0 (0) | MRS copyright; numbers cited only | 10 public |
| copper-plated | huang2013wien | 74 | 74 | 0 | 0 | 0 (0) | none stated; numbers cited only | 74 public |
| copper-plated | bigl2017 | 2 | 2 | 0 | 0 | 0 (0) | CC BY 4.0 | 2 public |
| copper-plated | guo2026 | 3 | 1 | 0 | 1 | 0 (0) | arXiv non-exclusive distribution licence; numbers cited only | 3 public |
| copper-plated | chen2026foil | 24 | 0 | 0 | 0 | 0 (0) | CC BY 4.0 | 24 public |
| copper-plated | li2020b | 1 | 1 | 0 | 0 | 0 (0) | CC BY 4.0 | 1 public |
| copper-plated | ahmed2020 | 2 | 0 | 0 | 1 | 0 (0) | IEEE copyright; numbers cited only | 2 public |
| copper-plated | xi2024 | 3 | 1 | 2 | 0 | 0 (0) | CC BY 4.0 | 3 public |
| copper-plated | kim2020 | 4 | 2 | 0 | 0 | 0 (0) | CC BY 4.0 | 4 public |
| copper-plated | stan2025 | 2 | 2 | 0 | 0 | 0 (0) | author manuscript; numbers cited only | 2 public |
| copper-plated | stan2026 | 2 | 2 | 0 | 0 | 0 (0) | author manuscript; numbers cited only | 2 public |
| copper-plated | ono2014 | 2 | 0 | 0 | 0 | 0 (0) | J-STAGE; numbers cited only | 2 public |
| copper-plated | tamakawa2007 | 3 | 0 | 0 | 0 | 0 (0) | J-STAGE; numbers cited only | 3 public |
| copper-plated | jiang2014 | 14 | 13 | 0 | 1 | 0 (0) | AIP copyright; numbers cited only | 14 public |
| copper-plated | marro2016 | 9 | 9 | 0 | 0 | 0 (0) | N/A | 9 public |
| copper-plated | godbole2026 | 6 | 0 | 1 | 6 | 0 (0) | IEEE copyright; numbers cited only | 6 public |
| copper-plated | quy2017 | 2 | 2 | 0 | 0 | 0 (0) | J-STAGE; numbers cited only | 2 public |
| copper-plated | islam2024 | 15 | 15 | 0 | 0 | 0 (0) | CC BY-NC-ND 4.0 | 15 public |
| copper-plated | huang2018 | 3 | 0 | 0 | 0 | 0 (0) | ECS copyright; numbers cited only | 3 public |
| copper-plated | loh2003 | 6 | 6 | 0 | 0 | 0 (0) | ECS copyright; numbers cited only | 6 public |
| copper-plated | rogers2021 | 20 | 0 | 0 | 0 | 0 (0) | copyright notice; website terms allow personal use only | 20 public |
| copper-plated | zhang2010 | 4 | 4 | 4 | 0 | 0 (0) | author copyright; numbers cited only | 4 public |
| copper-plated | hu2014 | 4 | 0 | 4 | 0 | 0 (0) | AIP copyright; numbers cited only | 4 public |
| fused-silica | puyo2021 | 1 | 0 | 0 | 0 | 0 (0) | repository copy; numbers only | 1 public |
| fused-silica | franta2016 | 2 | 0 | 2 | 2 | 2 (2444) | CC0 1.0 (database) | 2 public |
| fused-silica | malitson1965 | 3 | 0 | 3 | 3 | 0 (0) | CC0 1.0 (database) | 3 public |
| fused-silica | arosa2020 | 3 | 0 | 3 | 3 | 0 (0) | CC0 1.0 (database) | 3 public |
| fused-silica | popova1972 | 2 | 0 | 2 | 2 | 2 (400) | CC0 1.0 (database) | 2 public |
| fused-silica | leviton2006 | 3 | 0 | 1 | 0 | 3 (45) | arXiv licence not checked | 3 public |
| fused-silica | rego2023 | 8 | 0 | 8 | 0 | 0 (0) | CC BY | 8 public |
| fused-silica | waxler1971 | 2 | 0 | 0 | 1 | 0 (0) | US government work; not Standard Reference Data | 2 public |
| fused-silica | corning2014 | 9 | 0 | 0 | 0 | 0 (0) | copyright Corning 2014, all rights reserved | 9 public |
| fused-silica | heraeus_uqg | 29 | 0 | 0 | 0 | 1 (6) | distributor terms: no part of its literature to be reproduced without consent | 29 local |
| fused-silica | korth_silica | 5 | 0 | 0 | 5 | 0 (0) | no reuse term found on the vendor site | 5 public |
| fused-silica | usgs2131 | 2 | 0 | 0 | 0 | 1 (16) | US government work | 2 public |
| fused-silica | nist_apl2024 | 2 | 0 | 0 | 0 | 0 (0) | public domain (OpenAlex); NIST data, not Standard Reference Data | 2 public |
| fused-silica | silica_thz2021 | 18 | 0 | 0 | 0 | 0 (0) | CC BY | 18 public |
| fused-silica | jog1957 | 2 | 0 | 0 | 0 | 0 (0) | not stated | 2 public |
| fused-silica | donadio2003 | 5 | 0 | 0 | 5 | 0 (0) | arXiv licence not checked | 5 public |
| fused-silica | bertholds1988 | 2 | 0 | 0 | 2 | 0 (0) | not recorded | 0 public; 2 rows withdrawn on 2026-12-26, values seen only in a web search extract |
| linbo3-congruent | weis1985 | 142 | 0 | 0 | 142 | 4 (59) | not recorded; the paper is a compilation | 142 public |
| linbo3-congruent | chelladurai2025 | 36 | 31 | 0 | 30 | 8 (433) | CC BY 4.0 | 36 public |
| linbo3-congruent | li2022 | 3 | 0 | 0 | 1 | 0 (0) | CC BY 4.0 | 3 public |
| linbo3-congruent | zdravkovic2026 | 2 | 2 | 2 | 0 | 0 (0) | N/A | 2 public |
| linbo3-congruent | andrushchak2009 | 50 | 0 | 0 | 4 | 0 (0) | N/A | 50 public |
| linbo3-congruent | abarkan2008 | 8 | 0 | 0 | 0 | 0 (0) | N/A | 8 public |
| linbo3-congruent | ueki2009 | 4 | 0 | 0 | 0 | 0 (0) | N/A | 4 public |
| linbo3-congruent | nakano2017 | 4 | 0 | 0 | 0 | 0 (0) | N/A | 4 public |
| linbo3-congruent | anderson2025 | 3 | 0 | 0 | 0 | 0 (0) | N/A | 3 public |
| linbo3-congruent | veithen2004 | 8 | 0 | 0 | 0 | 0 (0) | N/A | 8 public |
| linbo3-congruent | zhu2021 | 4 | 0 | 0 | 4 | 0 (0) | N/A | 4 public |
| linbo3-congruent | zorzetti2023 | 4 | 0 | 2 | 0 | 0 (0) | N/A | 4 public |
| linbo3-congruent | zhang2022 | 1 | 0 | 0 | 1 | 0 (0) | N/A | 1 public |
| linbo3-congruent | kharel2021 | 1 | 0 | 0 | 1 | 0 (0) | N/A | 1 public |
| linbo3-congruent | bouchy2022 | 93 | 0 | 15 | 77 | 17 (176) | CC BY 4.0 | 93 public |
| linbo3-congruent | buzady2020 | 6 | 0 | 2 | 0 | 6 (84) | N/A | 6 public |
| linbo3-congruent | wu2015 | 2 | 0 | 0 | 0 | 0 (0) | N/A | 2 public |
| linbo3-congruent | ogi2002 | 30 | 0 | 0 | 18 | 0 (0) | N/A | 30 public |
| linbo3-congruent | zelmon1997 | 2 | 0 | 2 | 2 | 2 (52) | CC0 (database) | 2 public |
| linbo3-congruent | kovalevich2017 | 4 | 0 | 2 | 0 | 2 (36) | N/A | 4 public |
| linbo3-congruent | moretti2005 | 5 | 0 | 4 | 1 | 4 (40) | N/A | 5 public |
| linbo3-congruent | mys2015 | 10 | 0 | 0 | 10 | 0 (0) | N/A | 10 public |
| linbo3-congruent | bashir2024 | 20 | 2 | 0 | 0 | 2 (84) | CC BY | 20 public |
| linbo3-congruent | zhou2026 | 5 | 0 | 3 | 0 | 1 (8) | N/A | 5 public |
| linbo3-congruent | zhang2025 | 2 | 0 | 2 | 0 | 0 (0) | N/A | 2 public |
| linbo3-congruent | yao2008 | 6 | 0 | 0 | 0 | 0 (0) | N/A | 6 public |
| linbo3-congruent | alsayem2026 | 2 | 0 | 1 | 0 | 0 (0) | N/A | 2 public |
| linbo3-congruent | tichyracs2024 | 2 | 0 | 2 | 0 | 0 (0) | N/A | 2 public |
| linbo3-congruent | takizawa2010 | 12 | 4 | 0 | 0 | 4 (75) | N/A | 12 public |
| linbo3-congruent | hong2025 | 2 | 0 | 2 | 0 | 2 (52) | N/A | 2 public |
| molybdenum | gong2024 | 23 | 0 | 0 | 23 | 0 (0) | N/A | 23 public |
| molybdenum | liu2009 | 2 | 0 | 2 | 0 | 0 (0) | N/A | 2 public |
| molybdenum | hidnert1924 | 18 | 0 | 0 | 0 | 0 (0) | US government work | 18 public |
| molybdenum | corruccini1961 | 1 | 0 | 0 | 0 | 1 (13) | US government work | 1 public |
| molybdenum | ho1968 | 2 | 0 | 0 | 0 | 0 (0) | National Standard Reference Data Series; status not settled | 2 public |
| molybdenum | kalaswad2023 | 56 | 55 | 0 | 1 | 0 (0) | N/A | 56 public |
| optical-copper | rii_johnson1972 | 2 | 0 | 0 | 2 | 2 (90) | database entry CC0 1.0 | 2 public |
| optical-copper | rii_mcpeak2015 | 2 | 0 | 0 | 2 | 2 (282) | database entry CC0 1.0 | 2 public |
| optical-copper | rii_babar2015 | 2 | 0 | 0 | 2 | 2 (136) | database entry CC0 1.0 | 2 public |
| optical-copper | rii_hagemann1975 | 2 | 0 | 0 | 2 | 2 (62) | database entry CC0 1.0 | 2 public |
| optical-copper | rii_ordal1985 | 2 | 0 | 0 | 2 | 2 (66) | database entry CC0 1.0 | 2 public |
| optical-copper | rii_querry1985 | 2 | 0 | 0 | 2 | 2 (1090) | database entry CC0 1.0 | 2 public |
| optical-copper | rii_stahrenberg2001 | 2 | 0 | 0 | 2 | 2 (370) | database entry CC0 1.0 | 2 public |
| optical-fused-silica | rii_malitson1965 | 1 | 0 | 1 | 1 | 1 (127) | database entry CC0 1.0 | 1 public |
| optical-fused-silica | rii_arosa2020 | 1 | 0 | 1 | 1 | 1 (127) | database entry CC0 1.0 | 1 public |
| optical-fused-silica | rii_franta2016_plate | 2 | 0 | 2 | 2 | 2 (3556) | database entry CC0 1.0 | 2 public |
| optical-fused-silica | rii_popova1972 | 2 | 0 | 2 | 2 | 2 (194) | database entry CC0 1.0 | 2 public |
| optical-fused-silica | rii_nyakuchena2023 | 1 | 0 | 1 | 1 | 1 (123) | database entry CC0 1.0 | 1 public |
| optical-germanium | rii_nunley2016 | 2 | 0 | 0 | 2 | 2 (1142) | database entry CC0 1.0 | 2 public |
| optical-germanium | rii_aspnes1983 | 2 | 0 | 0 | 2 | 2 (92) | database entry CC0 1.0 | 2 public |
| optical-germanium | rii_jellison1992 | 2 | 0 | 0 | 2 | 2 (374) | database entry CC0 1.0 | 2 public |
| optical-germanium | rii_burnett2016 | 1 | 0 | 1 | 1 | 1 (121) | database entry CC0 1.0 | 1 public |
| optical-germanium | rii_icenogle1976 | 1 | 0 | 1 | 1 | 1 (121) | database entry CC0 1.0 | 1 public |
| optical-germanium | rii_amotchkina2020_substrate | 2 | 0 | 0 | 2 | 2 (1256) | database entry CC0 1.0 | 2 public |
| optical-germanium | rii_amotchkina2020_film | 2 | 0 | 0 | 2 | 2 (3142) | database entry CC0 1.0 | 2 public |
| optical-germanium | rii_ciesielski2018 | 2 | 0 | 0 | 2 | 2 (556) | database entry CC0 1.0 | 2 public |
| optical-linbo3 | rii_zelmon1997_o | 1 | 0 | 1 | 1 | 1 (127) | database entry CC0 1.0 | 1 public |
| optical-linbo3 | rii_zelmon1997_e | 1 | 0 | 1 | 1 | 1 (127) | database entry CC0 1.0 | 1 public |
| optical-linbo3 | rii_zelmon1997_mgo_o | 1 | 0 | 1 | 1 | 1 (127) | database entry CC0 1.0 | 1 public |
| optical-linbo3 | rii_zelmon1997_mgo_e | 1 | 0 | 1 | 1 | 1 (127) | database entry CC0 1.0 | 1 public |
| optical-linbo3 | rii_gayer2008_5_o | 1 | 0 | 1 | 1 | 1 (127) | database entry CC0 1.0 | 1 public |
| optical-linbo3 | rii_gayer2008_5_e | 1 | 0 | 1 | 1 | 1 (127) | database entry CC0 1.0 | 1 public |
| optical-linbo3 | rii_gayer2008_1_e | 1 | 0 | 1 | 1 | 1 (127) | database entry CC0 1.0 | 1 public |
| optical-litao3 | rii_bond1965_o | 1 | 0 | 0 | 1 | 1 (22) | database entry CC0 1.0 | 1 public |
| optical-litao3 | rii_bond1965_e | 1 | 0 | 0 | 1 | 1 (22) | database entry CC0 1.0 | 1 public |
| optical-si3n4 | rii_luke2015 | 1 | 0 | 1 | 1 | 1 (127) | database entry CC0 1.0 | 1 public |
| optical-si3n4 | rii_philipp1973 | 1 | 0 | 1 | 1 | 1 (125) | database entry CC0 1.0 | 1 public |
| optical-si3n4 | rii_beliaev2022 | 2 | 0 | 0 | 2 | 2 (1394) | database entry CC0 1.0 | 2 public |
| optical-si3n4 | rii_kischkat2012_sin | 2 | 0 | 0 | 2 | 2 (2834) | database entry CC0 1.0 | 2 public |
| optical-si3n4 | rii_vogt2015_1 | 2 | 0 | 0 | 2 | 2 (292) | database entry CC0 1.0 | 2 public |
| optical-si3n4 | rii_vogt2015_2 | 2 | 0 | 0 | 2 | 2 (292) | database entry CC0 1.0 | 2 public |
| optical-si3n4 | rii_vogt2015_3 | 2 | 0 | 0 | 2 | 2 (292) | database entry CC0 1.0 | 2 public |
| optical-silicon-amorphous | rii_franta2013 | 2 | 0 | 2 | 2 | 2 (354) | database entry CC0 1.0 | 2 public |
| optical-silicon-amorphous | rii_karaman2025 | 2 | 0 | 0 | 2 | 2 (2082) | database entry CC0 1.0 | 2 public |
| optical-silicon | rii_aspnes1983 | 2 | 0 | 0 | 2 | 2 (92) | database entry CC0 1.0 | 2 public |
| optical-silicon | rii_jellison1992 | 2 | 0 | 0 | 2 | 2 (372) | database entry CC0 1.0 | 2 public |
| optical-silicon | rii_vuye1993 | 2 | 0 | 0 | 2 | 2 (258) | database entry CC0 1.0 | 2 public |
| optical-silicon | rii_sik1998 | 2 | 0 | 0 | 2 | 2 (94) | database entry CC0 1.0 | 2 public |
| optical-silicon | rii_green1995 | 2 | 0 | 0 | 2 | 2 (197) | database entry CC0 1.0 | 2 public |
| optical-silicon | rii_green2008 | 2 | 0 | 0 | 2 | 2 (242) | database entry CC0 1.0 | 2 public |
| optical-silicon | rii_schinke2015 | 2 | 0 | 0 | 2 | 2 (242) | database entry CC0 1.0 | 2 public |
| optical-silicon | rii_daub1995 | 1 | 0 | 0 | 1 | 1 (71) | database entry CC0 1.0 | 1 public |
| optical-silicon | rii_salzberg1957 | 1 | 0 | 1 | 1 | 1 (122) | database entry CC0 1.0 | 1 public |
| optical-silicon | rii_edwards1980 | 1 | 0 | 1 | 1 | 1 (121) | database entry CC0 1.0 | 1 public |
| optical-silicon | rii_chandlerhorowitz2005 | 2 | 0 | 1 | 2 | 2 (505) | database entry CC0 1.0 | 2 public |
| optical-silicon | rii_franta2017_20c | 2 | 0 | 2 | 2 | 2 (3556) | database entry CC0 1.0 | 2 public |
| optical-silicon | rii_franta2017_300k | 2 | 0 | 2 | 2 | 2 (3556) | database entry CC0 1.0 | 2 public |
| optical-silicon | rii_franta2017_400k | 2 | 0 | 2 | 2 | 2 (3556) | database entry CC0 1.0 | 2 public |
| optical-silicon | rii_wang2025_25c | 2 | 0 | 0 | 2 | 2 (432) | database entry CC0 1.0 | 2 public |
| optical-silicon | rii_wang2025_65c | 2 | 0 | 0 | 2 | 2 (432) | database entry CC0 1.0 | 2 public |
| optical-silicon | rii_shkondin2017 | 2 | 0 | 0 | 2 | 2 (2002) | database entry CC0 1.0 | 2 public |
| optical-sio2-film | rii_lemarchand2013 | 2 | 0 | 0 | 2 | 2 (902) | database entry CC0 1.0 | 2 public |
| optical-sio2-film | rii_gao2013 | 2 | 0 | 0 | 2 | 2 (1000) | database entry CC0 1.0 | 2 public |
| optical-sio2-film | rii_kischkat2012_sio2 | 2 | 0 | 0 | 2 | 2 (2834) | database entry CC0 1.0 | 2 public |
| optical-sio2-film | rii_rodriguez2016 | 2 | 0 | 0 | 2 | 2 (408) | database entry CC0 1.0 | 2 public |
| optical-sio2-film | rii_franta2016_25c | 2 | 0 | 2 | 2 | 2 (3556) | database entry CC0 1.0 | 2 public |
| optical-sio2-film | rii_franta2016_300c | 2 | 0 | 2 | 2 | 2 (3556) | database entry CC0 1.0 | 2 public |
| si3n4-film | beliaev2022 | 22 | 0 | 10 | 0 | 0 (0) | reported as CC BY 4.0; the accepted version read does not state it | 22 public |
| si3n4-film | nagakubo2019 | 12 | 0 | 2 | 4 | 0 (0) | N/A | 12 public |
| si3n4-film | vaziri2025 | 1 | 0 | 0 | 0 | 0 (0) | N/A | 1 public |
| si3n4-film | xu2023 | 20 | 0 | 15 | 0 | 0 (0) | N/A | 20 public |
| si3n4-film | kanellopulos2024 | 18 | 0 | 6 | 0 | 0 (0) | N/A | 18 public |
| si3n4-film | klass2022 | 2 | 0 | 2 | 0 | 0 (0) | CC BY | 2 public |
| si3n4-film | martins2008 | 6 | 0 | 2 | 0 | 0 (0) | N/A | 6 public |
| si3n4-film | gan2018 | 3 | 0 | 0 | 0 | 0 (0) | CC BY | 3 public |
| si3n4-film | gyger2020 | 1 | 0 | 0 | 0 | 0 (0) | N/A | 1 public |
| si3n4-film | dergez2017 | 3 | 0 | 0 | 0 | 0 (0) | N/A | 3 public |
| si3n4-film | ftouni2015 | 11 | 0 | 0 | 7 | 0 (0) | N/A | 11 public |
| si3n4-film | pecvd-sin-2006 | 1 | 0 | 0 | 1 | 0 (0) | N/A | 1 public |
| silicon | sproul1991 | 12 | 0 | 6 | 7 | 5 (25) | N/A | 12 public |
| silicon | misiakos1993 | 1 | 0 | 0 | 0 | 0 (0) | N/A | 1 public |
| silicon | altermatt2003 | 1 | 0 | 0 | 0 | 0 (0) | N/A | 1 public |
| silicon | green1990 | 2 | 0 | 0 | 0 | 0 (0) | N/A | 2 public |
| silicon | klaassen1991 | 12 | 0 | 12 | 9 | 0 (0) | N/A | 12 public |
| silicon | klaassen1992a | 44 | 0 | 42 | 21 | 0 (0) | N/A | 44 public |
| silicon | bludau1974 | 6 | 0 | 6 | 0 | 0 (0) | N/A | 6 public |
| silicon | odonnell1991 | 3 | 0 | 3 | 3 | 0 (0) | N/A | 3 public |
| silicon | palankovski2000 | 32 | 0 | 6 | 32 | 0 (0) | N/A | 32 public |
| silicon | caughey1967 | 14 | 0 | 14 | 0 | 0 (0) | N/A | 14 public |
| silicon | masetti1983 | 22 | 0 | 22 | 0 | 0 (0) | N/A | 22 public |
| silicon | thurber1981 | 24 | 0 | 24 | 0 | 0 (0) | US government work, not subject to copyright in the USA | 24 public |
| silicon | arora1982 | 6 | 0 | 6 | 6 | 0 (0) | N/A | 6 public |
| silicon | scharf2015 | 28 | 0 | 28 | 0 | 6 (42) | N/A | 28 public |
| silicon | becker2011 | 24 | 0 | 24 | 0 | 0 (0) | N/A | 24 public |
| silicon | jacoboni1977 | 2 | 0 | 2 | 2 | 0 (0) | N/A | 2 public |
| silicon | dziewior1977 | 2 | 0 | 0 | 0 | 0 (0) | N/A | 2 public |
| silicon | sinton1987 | 1 | 0 | 0 | 1 | 0 (0) | N/A | 1 public |
| silicon | richter2012 | 12 | 0 | 11 | 1 | 0 (0) | N/A | 12 public |
| silicon | niewelt2022 | 8 | 0 | 7 | 4 | 0 (0) | CC BY-NC-ND | 8 public |
| silicon | curras2022 | 19 | 0 | 19 | 0 | 0 (0) | N/A | 19 public |
| silicon | massey2006 | 6 | 0 | 6 | 6 | 0 (0) | N/A | 6 public |
| silicon | overstraeten1970 | 5 | 0 | 4 | 5 | 0 (0) | N/A | 5 public |
| silicon | okuto1975 | 8 | 0 | 8 | 8 | 0 (0) | N/A | 8 public |
| silicon | nedeljkovic2011 | 16 | 0 | 0 | 0 | 0 (0) | N/A | 16 public |
| silicon | soref1987 | 8 | 0 | 0 | 8 | 0 (0) | N/A | 8 public |
| silicon | frey2006 | 38 | 0 | 30 | 0 | 4 (20) | N/A | 38 public |
| silicon | schinke2015 | 2 | 0 | 0 | 2 | 2 (64) | refractiveindex.info data CC0 | 2 public |
| silicon | green2008 | 2 | 0 | 0 | 2 | 2 (64) | refractiveindex.info data CC0 | 2 public |
| silicon | green1995 | 1 | 0 | 0 | 1 | 1 (31) | refractiveindex.info data CC0 | 1 public |
| silicon | li1980 | 6 | 0 | 0 | 0 | 0 (0) | NIST Standard Reference Data, copyright of the U.S. Secretary of Commerce; reproduction needs prior permission | 6 public |
| silicon | komma2012 | 1 | 0 | 0 | 1 | 0 (0) | N/A | 1 public |
| silicon | glassbrenner1964 | 2 | 0 | 0 | 0 | 1 (9) | N/A | 2 public |
| silicon | hpl1972 | 1 | 0 | 0 | 0 | 0 (0) | NIST Standard Reference Data, copyright of the U.S. Secretary of Commerce; reproduction needs prior permission | 1 public |
| silicon | asheghi2002 | 9 | 9 | 0 | 3 | 0 (0) | N/A | 9 public |
| silicon | asheghi1997 | 3 | 3 | 0 | 0 | 0 (0) | N/A | 3 public |
| silicon | cuffe2015 | 11 | 11 | 0 | 0 | 0 (0) | N/A | 11 public |
| silicon | desai1986 | 2 | 0 | 0 | 0 | 0 (0) | NIST Standard Reference Data, copyright of the U.S. Secretary of Commerce; reproduction needs prior permission | 2 public |
| silicon | janaf1998 | 1 | 0 | 0 | 0 | 0 (0) | NIST Standard Reference Data, copyright of the U.S. Secretary of Commerce; reproduction needs prior permission | 1 public |
| silicon | middelmann2015 | 2 | 0 | 0 | 0 | 1 (58) | N/A | 2 public |
| silicon | swenson1983 | 2 | 0 | 0 | 0 | 0 (0) | NIST Standard Reference Data, copyright of the U.S. Secretary of Commerce; reproduction needs prior permission | 2 public |
| silicon | okada1984 | 3 | 0 | 3 | 0 | 0 (0) | N/A | 3 public |
| silicon | hall1967 | 11 | 0 | 0 | 3 | 0 (0) | N/A | 11 public |
| silicon | krupka2006 | 4 | 1 | 0 | 0 | 0 (0) | N/A | 4 public |
| sio2-film-elastic | devos2008 | 1 | 0 | 0 | 0 | 0 (0) | N/A | 1 public |
| sio2-film-elastic | huynh2017 | 2 | 2 | 2 | 0 | 0 (0) | N/A | 2 public |
| sio2-film-elastic | ogi2008 | 22 | 22 | 0 | 0 | 0 (0) | N/A | 22 public |
| sio2-film-elastic | nagakubo2019 | 12 | 0 | 2 | 4 | 0 (0) | N/A | 12 public |
| sio2-film-elastic | granata2020 | 18 | 0 | 12 | 0 | 0 (0) | N/A | 18 public |
| sio2-film-elastic | bracco2026 | 29 | 0 | 9 | 0 | 0 (0) | CC BY 4.0 | 29 public |
| sio2-film-elastic | berger2024 | 5 | 0 | 0 | 1 | 0 (0) | CC BY 4.0 | 5 public |
| sio2-pecvd-teos | goodson1993 | 19 | 19 | 4 | 0 | 0 (0) | copyright IEEE; numbers only | 19 public |
| sio2-pecvd-teos | kading1994 | 6 | 6 | 0 | 0 | 0 (0) | copyright AIP; numbers only | 6 public |
| sio2-pecvd-teos | lee1997 | 1 | 0 | 0 | 0 | 0 (0) | abstract only | 1 public |
| sio2-pecvd-teos | muon2022 | 2 | 0 | 0 | 0 | 0 (0) | arXiv licence not checked | 2 public |
| sio2-pecvd-teos | buckled2023 | 6 | 0 | 0 | 2 | 0 (0) | arXiv licence not checked | 6 public |
| sio2-pecvd-teos | mit6777 | 11 | 0 | 0 | 11 | 0 (0) | not stated | 11 public |
| sio2-pecvd-teos | zhao1999 | 4 | 0 | 0 | 0 | 0 (0) | abstract only | 4 public |
| sio2-pecvd-teos | chen2000 | 12 | 0 | 0 | 0 | 0 (0) | copyright AVS; numbers only | 12 public |
| sio2-pecvd-teos | astar_clad | 15 | 10 | 10 | 0 | 0 (0) | not checked | 15 public |
| sio2-pecvd-teos | puyo2021 | 5 | 0 | 1 | 0 | 0 (0) | repository copy; numbers only | 5 public |
| sio2-pecvd-teos | zhang2000 | 1 | 0 | 0 | 0 | 0 (0) | CC BY (OpenAlex) | 1 public |
| sio2-pecvd-teos | heater2022 | 4 | 0 | 1 | 0 | 0 (0) | CC BY | 4 public |
| sio2-pecvd-teos | henager1991 | 1 | 0 | 0 | 0 | 0 (0) | US DOE report | 1 public |
| sio2-pecvd-teos | cahill1994 | 2 | 0 | 0 | 0 | 0 (0) | abstract only | 2 public |
| sio2-pecvd-teos | arbabi2013 | 2 | 0 | 2 | 0 | 0 (0) | abstract only | 2 public |
| sio2-pecvd-teos | elshaari2016 | 2 | 0 | 2 | 0 | 1 (15) | not checked | 2 public |
| sio2-pecvd-teos | icpcvd2022 | 4 | 0 | 0 | 0 | 0 (0) | CC BY | 4 public |
| sio2-pecvd-teos | giuliano2022 | 5 | 5 | 0 | 0 | 0 (0) | numbers only | 5 public |
| sio2-pecvd-teos | nbteos2023 | 1 | 0 | 1 | 0 | 0 (0) | CC BY | 1 public |
| sio2-pecvd-teos | lowloss2023 | 6 | 0 | 2 | 0 | 0 (0) | arXiv licence not checked | 6 public |
| sio2-pecvd-teos | kischkat2012 | 3 | 0 | 3 | 3 | 2 (2902) | CC0 1.0 (database) | 3 public |
| sio2-pecvd-teos | lemarchand2013 | 3 | 0 | 3 | 3 | 0 (0) | CC0 1.0 (database) | 3 public |
| sio2-pecvd-teos | gao2013 | 1 | 0 | 1 | 1 | 0 (0) | CC0 1.0 (database) | 1 public |
| sio2-pecvd-teos | rodriguez2016 | 2 | 0 | 2 | 2 | 0 (0) | CC0 1.0 (database) | 2 public |
| sio2-pecvd-teos | franta2016 | 8 | 0 | 8 | 8 | 2 (2444) | CC0 1.0 (database) | 8 public |
| sio2-thermal-oxide | goodson1993 | 1 | 1 | 0 | 0 | 0 (0) | copyright IEEE; numbers only | 1 public |
| sio2-thermal-oxide | kading1994 | 9 | 9 | 0 | 0 | 0 (0) | copyright AIP; numbers only | 9 public |
| sio2-thermal-oxide | avs2011 | 3 | 0 | 0 | 0 | 0 (0) | not stated | 3 public |
| sio2-thermal-oxide | muon2022 | 2 | 0 | 0 | 0 | 0 (0) | arXiv licence not checked | 2 public |
| sio2-thermal-oxide | kosowsky1997 | 1 | 0 | 0 | 0 | 0 (0) | copyright AIP; numbers only | 1 public |
| sio2-thermal-oxide | tsou2005 | 3 | 0 | 0 | 0 | 0 (0) | not stated | 3 public |
| sio2-thermal-oxide | martins2008 | 3 | 0 | 0 | 0 | 0 (0) | arXiv licence not checked | 3 public |
| sio2-thermal-oxide | buckled2023 | 3 | 0 | 0 | 0 | 0 (0) | arXiv licence not checked | 3 public |
| sio2-thermal-oxide | herzinger1998 | 1 | 0 | 1 | 0 | 0 (0) | abstract only | 1 public |
| sio2-thermal-oxide | ucl1995 | 2 | 0 | 0 | 2 | 0 (0) | copyright IOP; numbers only | 2 public |
| sio2-thermal-oxide | mit6777 | 2 | 0 | 0 | 2 | 0 (0) | not stated | 2 public |
| underfill-fp4526 | yang2007 | 50 | 7 | 41 | 0 | 6 (164) | all rights reserved (statement in the thesis) | 50 public |
| underfill-fp4526 | yang2003 | 16 | 12 | 14 | 0 | 0 (0) | copyright IEEE | 16 public |
| underfill-fp4526 | henkel2014 | 9 | 0 | 0 | 0 | 0 (0) | not stated on the sheet | 9 public |

## Log
- 2026-12-26 15:03 PST: split, cleaning, licence page and checks done.
- 2026-12-26 15:08 PST: 191 rows moved back after the new decisions, drafts cleaned, second local copy made, checks rerun.
