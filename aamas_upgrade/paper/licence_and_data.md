# Licence and data (checked 2026-11-09)

## What we use

The real-tender scoreboard uses the supplementary file `mmc2.zip` of García Rodríguez, Rodríguez-Montequín,
Ballesteros-Pérez, Love and Signor (2022), *Automation in Construction* 133, 104047 (sha256 and download date in
`docs/experiment_log.md`, D1). The file is stored outside the repository
(`C:/Users/Lohit Vijayabaskar/real_data/rodriguez2022/`) and is not committed.

## What was found

- Several university repositories (UPV, Oviedo, Curtin) list the **article** as open access under **CC BY-NC-ND 4.0**
  (attribution, non-commercial, no derivatives).
- **Not verified:** the licence of the *supplementary data file* itself. The publisher's page could not be read here
  (the page only redirects). A repository entry for the article does not settle the data's terms.
- The data in that file were themselves assembled from other studies (for example the Italian Turin data relate to
  Conley and Decarolis 2016). Their original terms are unknown to us.

## What this means for the demo (recommendation, not a legal opinion)

1. Keep the real-tender scoreboard **off by default** (`DEMO_SHOW_REAL=1`), as it is now.
2. Never commit, host or show raw real bids. The repository contains none.
3. A "no derivatives" licence concerns adaptations of the licensed work; whether per-tender scores computed from the
   data count is not something we can settle. The safe options are: (a) ask the corresponding author of the article
   (or the publisher) in writing whether precomputed scores may be shown in a public demo, or (b) drop the real tab from
   the shipped demo and report the real-data numbers in the paper only, with attribution.
4. In the paper, cite the article and state the licence as reported by repositories, plus "not verified at the publisher".

## Decision needed

Which of 3(a) or 3(b)? Sending the email to the author is an outward action and needs your go-ahead.

## Our own code and results

The repository has **no LICENSE file**. Without one, others have no right to reuse the code. Choosing a licence
(for example MIT or Apache-2.0 for code, CC BY 4.0 for the written results) is the authors' and institution's
decision. Check any university policy on research software before choosing.

## Update 2026-11-16: the focused frontend now has a Real tenders menu

At the user's request the focused frontend (`aamas_upgrade/frontend_focused`) lets a visitor play 30-tender windows of the Italian, Brazilian and Japanese tenders on the desk, with our detectors scoring them live. This shows real bids on screen (with the file's own firm identifiers). The data licence question above is **still open**, and the menu says so. What the code does to limit the exposure: the CSV files are read from outside the repository and never copied into it; derived per-window scores are cached in `aamas_upgrade/cache_real/`, which is gitignored; the menu states the source, the reported CC BY-NC-ND 4.0 licence of the article and that the data file's licence is unverified. Before this build is shown at a booth, posted, or its screenshots published, the authors should decide between recommendations 3(a) and 3(b) above.
