// Anomaly table. Order matters: an anomaly's index and its tests' indexes seed test outcomes, so append only.
// Text keys are written out in full so the lang test can find them. Numbers are first guesses, tune freely.
// sections: intro is always read, description once `studied` reaches describeAt, the rest by one test each
// tests: mins of site time, D-class used, research paid; outcomes weighted by w, lost = D-class that do not come back
export const ANOMALIES = {
  scp999: {
    cls: 'safe', cell: 'cellSafe', allowance: 150, fee: 400, study: 2, maxStudy: 2, describeAt: 20,
    nameKey: 'scp999Name', classKey: 'scp999Class',
    sections: [
      { id: 'intro', textKey: 'scp999SecIntro' },
      { id: 'description', textKey: 'scp999SecDescription' },
      { id: 'appearance', textKey: 'scp999SecAppearance' },
      { id: 'effects', textKey: 'scp999SecEffects' },
      { id: 'diet', textKey: 'scp999SecDiet' },
      { id: 'temperament', textKey: 'scp999SecTemperament' },
    ],
    tests: [
      { id: 'observe', nameKey: 'scp999TestObserve', mins: 30, dclass: 0, research: 5, section: 'appearance',
        outcomes: [{ key: 'A', w: 2, lost: 0, logKey: 'scp999LogObserveA' }, { key: 'B', w: 1, lost: 0, logKey: 'scp999LogObserveB' }] },
      { id: 'contact', nameKey: 'scp999TestContact', mins: 60, dclass: 1, research: 10, section: 'effects',
        outcomes: [{ key: 'A', w: 2, lost: 0, logKey: 'scp999LogContactA' }, { key: 'B', w: 1, lost: 0, logKey: 'scp999LogContactB' }] },
      { id: 'feeding', nameKey: 'scp999TestFeeding', mins: 120, dclass: 0, research: 12, section: 'diet',
        outcomes: [{ key: 'A', w: 2, lost: 0, logKey: 'scp999LogFeedingA' }, { key: 'B', w: 1, lost: 0, logKey: 'scp999LogFeedingB' }] },
      { id: 'agitation', nameKey: 'scp999TestAgitation', mins: 240, dclass: 1, research: 25, section: 'temperament',
        outcomes: [{ key: 'A', w: 1, lost: 0, logKey: 'scp999LogAgitationA' }, { key: 'B', w: 1, lost: 1, logKey: 'scp999LogAgitationB' }] },
    ],
  },
};
