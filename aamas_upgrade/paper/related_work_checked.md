# Related work: what has been checked (2026-11-09)

"Checked" here means: the bibliographic record (authors, title, venue, year, pages) was confirmed from at least
one index page (RePEc/EconPapers, IDEAS, NBER, a university repository). Almost all full texts are behind
paywalls, so **what each paper says inside was not read**; the one-line descriptions come from abstracts and
index pages. Before a reference goes into the paper, whoever cites it should read the paper itself.

| Reference | Record confirmed | What the abstract says (not read in full) | How we would use it |
|---|---|---|---|
| Porter, R. H. and Zona, J. D. (1993). Detection of bid rigging in procurement auctions. *Journal of Political Economy* 101(3), 518-538 (NBER w4013, 1992). | yes (EconPapers, NBER) | Long Island highway paving; compares ring members and non-members, detection relies on limited participation. | Origin of participation-based tests; supports our participation features. |
| Bajari, P. and Ye, L. (2003). Deciding between competition and collusion. *Review of Economics and Statistics* 85(4), 971-989. | yes (EconPapers, IDEAS) | Structural tests of conditional independence and exchangeability of bids; Midwest construction bids. | Origin of dependence tests between bidders; supports our dependence features. |
| Abrantes-Metz, R. M., Froeb, L. M., Geweke, J. and Taylor, C. T. (2006). A variance screen for collusion. *International Journal of Industrial Organization* 24(3), 467-486. | yes (EconPapers; FTC working paper 275) | Low price variance as a collusion screen; gasoline and a seafood bid-rigging case. | A candidate original source for the variance (CV) screen. |
| Conley, T. G. and Decarolis, F. (2016). Detecting bidders groups in collusive auctions. *AEJ: Microeconomics* 8(2), 1-38. | yes (EconPapers, IDEAS) | Tests for coordinated entry and bidding in average-bid auctions; validated on Turin auctions rigged by 8 groups of 95 firms. | Source of the Italian (Turin) data behind our real-data check; context for average-bid rules. |
| Imhof, D., Karagok, Y. and Rutz, S. (2018). Screening for bid rigging, does it work? *Journal of Competition Law and Economics* 14(2), 235-261 (DOI 10.1093/joclec/nhy006). | yes (EconPapers, IDEAS) | Variance, cover-bidding and rotation screens on Swiss road construction; led to a 2016 sanction. | A candidate original source for the CV and relative-distance screens. The exact screen definitions were **not** confirmed from the paper. |
| Huber, M. and Imhof, D. (2019). Machine learning with screens for detecting bid-rigging cartels. *International Journal of Industrial Organization* 65, 277-301. | yes (EconPapers) | Screens plus machine learning on Swiss construction tenders; a two-step procedure. A DOI in a 2023 news item looks wrong and was not used. | The closest published relative of "machine learning on screens"; our `previous` and `rl_screens` detectors are in this family. |
| Garcia Rodriguez, M. J., Rodriguez-Montequin, V., Ballesteros-Perez, P., Love, P. E. D. and Signor, R. (2022). Collusion detection in public procurement auctions with machine learning algorithms. *Automation in Construction* 133, 104047 (DOI 10.1016/j.autcon.2021.104047). | yes (several university repositories) | Eleven machine-learning algorithms on collusion data from Brazil, Italy, Japan, Switzerland and the USA. | The source of our real data (supplementary file, see `licence_and_data.md`). |

## The open item from the demo plan: the original source of the CV screen

`bidrig/tender_screen.py` calls the CV screen "a published screen from the bid-rigging screening literature".
Two sources are candidates and **neither has been confirmed to define the screen the way we compute it**:
Abrantes-Metz et al. (2006), a variance screen, and Imhof et al. (2018), which uses a coefficient of
variation and relative distance on bid data. The honest options are: cite both as "variance-based screens
in the literature", or read both papers and name the one that matches our definition. Decision needed.

## Not yet searched

Ishii (Okinawa/Japan data), the Brazilian Petrobras case data source, the Swiss data sources in the
supplementary file, sequential change-detection references (CUSUM, Shiryaev-Roberts) and the
multi-agent-learning literature that item 4 relates to (independent Q-learning, tacit collusion by
learning algorithms). Each needs the same record check before use.
