import type { IndianState, LookupOutcome, LookupRecord, Scheme } from "../engine/types";
import { SEED_PROFILES, type SeedProfile } from "./profiles";

function toLookupRecord(profile: SeedProfile): LookupRecord {
  return {
    profileId: profile.id,
    scheme: profile.scheme,
    state: profile.state,
    application: profile.application,
    payment: profile.payment,
    nameMismatch: profile.nameMismatch
  };
}

export function performMockLookup(params: {
  scheme: Scheme;
  state: IndianState;
  profileId: string | null;
  simulateFailure: boolean;
}): LookupOutcome {
  if (params.simulateFailure) {
    return { available: false, record: null, reason: "simulated_failure" };
  }

  if (params.profileId) {
    const selected = SEED_PROFILES.find((p) => p.id === params.profileId);
    if (!selected) {
      return { available: false, record: null, reason: "profile_not_found" };
    }
    if (selected.scheme !== params.scheme || selected.state !== params.state) {
      return { available: false, record: null, reason: "record_conflict" };
    }
    return { available: true, record: toLookupRecord(selected) };
  }

  const matched = SEED_PROFILES.find(
    (p) => p.scheme === params.scheme && p.state === params.state
  );
  if (!matched) {
    return { available: false, record: null, reason: "no_matching_record" };
  }
  return { available: true, record: toLookupRecord(matched) };
}
