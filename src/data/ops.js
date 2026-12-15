// Staff and economy numbers. First guesses, tune freely.
export const STAFF = { researcher: { hire: 100, salary: 40, mins: 60 } };   // mins: time until a hire arrives
export const CAP = { base: 2, perOffice: 3 };                              // researchers <= base + perOffice * built offices
export const DCLASS = { batch: 1, req: { base: 60, step: 30 } };           // daily free batch; requisition price base + step * reqs today
