export default function About() {
  return (
    <div>
      <h3>What this is</h3>
      <p>
        A testbed for bid rigging in repeated first-price procurement tenders. Firms with persistent identities bid in a sequence of tenders against a public cost estimate. A cartel scheme can be imposed on some of them. A detector sees only what a buyer sees: every bid, who placed it, and the public estimate.
      </p>
      <h3>What it can and cannot show</h3>
      <ul>
        <li>On simulated markets, our four detectors lead nine published methods that we re-implemented (macro AUC 0.848 to 0.864 against 0.806 or lower).</li>
        <li>On real tenders from Brazil, Italy and Japan, none of our detectors beat the published coefficient-of-variation screen. We report this as it is.</li>
        <li>Four of the eight schemes stay below AUC 0.85 when held out: partial cartels inside a competitive fringe, bid suppression, noisy or defecting cartels, and intermittent cartels at unseen cost spreads.</li>
        <li>Uniform-markup collusion cannot be identified from bids alone; it is in the menu as a control.</li>
        <li>Cartels are imposed by us, not equilibrium behaviour, and the alarm threshold calibrated on simulated markets did not carry over to real data.</li>
      </ul>
      <h3>Credits</h3>
      <p>
        Published methods and the coefficient-of-variation screen are not ours; the published methods are our re-implementations, not the authors' code. The real datasets are from García Rodríguez et al. (2022), Automation in Construction 133, 104047.
      </p>
    </div>
  );
}
