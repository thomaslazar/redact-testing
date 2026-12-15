// Incident table, rolled once per site hour in this order. First guesses, tune freely.
// chance is per hour: fault per held anomaly by class, unrest per D-class in a block, accident per running test.
// hours: how long a hurt person is off duty; hurt: chance a covering guard is hurt
export const INCIDENTS = {
  fault: { chance: { safe: 0.004 }, covered: { cost: 40 }, open: { cost: 120 }, memoKey: { covered: 'incFaultCovered', open: 'incFaultOpen' } },
  unrest: { chance: 0.002, covered: { hurt: 0.25, hours: 12 }, open: { lost: 1 }, memoKey: { covered: 'incUnrestCovered', open: 'incUnrestOpen' } },
  accident: { chance: 0.02, hours: 12, memoKey: { covered: 'incAccident', open: 'incAccident' } },
  hug: { chance: 0.01, anomaly: 'scp999', memoKey: { covered: 'incHugCovered', open: 'incHugOpen' } },
};
