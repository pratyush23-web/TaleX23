const { calculateDistanceKm } = require('./locationService');

const LEVEL_RANK = {
  Beginner: 1,
  Intermediate: 2,
  Advanced: 3,
};

function normalizeToken(value) {
  return String(value || '')
    .trim()
    .toLowerCase();
}

/**
 * Determine whether two skills match directly (by skillId, exact normalized name,
 * or clear phrase containment for closely related labels like "React" & "React Development").
 */
function skillsMatch(skillA, skillB) {
  if (skillA?.skillId && skillB?.skillId && String(skillA.skillId) === String(skillB.skillId)) {
    return true;
  }

  const nameA = normalizeToken(skillA?.name);
  const nameB = normalizeToken(skillB?.name);
  if (!nameA || !nameB) return false;

  if (nameA === nameB) return true;

  // Allow safe whole-word/phrase overlap (e.g., "Python" <-> "Python Programming")
  if (nameA.length >= 3 && nameB.length >= 3) {
    if (nameA.includes(nameB) || nameB.includes(nameA)) {
      return true;
    }
  }

  return false;
}

/**
 * Find directional skill overlaps:
 * learnerSkills (wanted) matched against teacherSkills (offered).
 */
function findSkillOverlaps(learnerSkills = [], teacherSkills = []) {
  const matches = [];
  for (const wanted of learnerSkills) {
    for (const offered of teacherSkills) {
      if (skillsMatch(wanted, offered)) {
        matches.push({
          wantedSkill: wanted.name,
          wantedLevel: wanted.level || 'Beginner',
          offeredSkill: offered.name,
          offeredLevel: offered.level || 'Intermediate',
        });
      }
    }
  }
  return matches;
}

/**
 * 1. Skill Compatibility (Weight: 50%)
 * - Reciprocal match (A learns from B AND B learns from A): 35–50 points based on overlap breadth
 * - One-way match (only one direction overlaps): up to 28 points
 * - Zero overlap: 0 points
 */
function computeSkillScore(currentUser, candidate) {
  const candidateCanTeachMe = findSkillOverlaps(
    currentUser.learningSkills,
    candidate.teachingSkills
  );
  const iCanTeachCandidate = findSkillOverlaps(
    candidate.learningSkills,
    currentUser.teachingSkills
  );

  const hasIncoming = candidateCanTeachMe.length > 0;
  const hasOutgoing = iCanTeachCandidate.length > 0;

  let score = 0;
  if (hasIncoming && hasOutgoing) {
    // Reciprocal skill barter: base 40 + up to 10 based on how well both users' learning lists are covered
    const myWantedCount = Math.max(1, (currentUser.learningSkills || []).length);
    const theirWantedCount = Math.max(1, (candidate.learningSkills || []).length);
    const incomingUnique = new Set(candidateCanTeachMe.map((m) => normalizeToken(m.wantedSkill))).size;
    const outgoingUnique = new Set(iCanTeachCandidate.map((m) => normalizeToken(m.wantedSkill))).size;
    const avgCoverage = Math.min(
      1,
      (incomingUnique / myWantedCount + outgoingUnique / theirWantedCount) / 2
    );
    score = Math.round(40 + avgCoverage * 10);
  } else if (hasIncoming || hasOutgoing) {
    // One-way match: base 22 + up to 6 for extra overlaps
    const count = Math.max(candidateCanTeachMe.length, iCanTeachCandidate.length);
    score = Math.min(28, 22 + Math.min(count - 1, 2) * 3);
  }

  return {
    score,
    max: 50,
    isMutual: hasIncoming && hasOutgoing,
    candidateCanTeachMe,
    iCanTeachCandidate,
  };
}

/**
 * 2. Experience Compatibility (Weight: 15%)
 * Evaluates whether the teacher's level meets or exceeds the learner's level
 * across matched skill pairs.
 */
function computeExperienceScore(skillResult) {
  const pairs = [
    ...skillResult.candidateCanTeachMe,
    ...skillResult.iCanTeachCandidate,
  ];

  if (pairs.length === 0) {
    return { score: 0, max: 15 };
  }

  let totalPairRatio = 0;
  for (const pair of pairs) {
    const teacherRank = LEVEL_RANK[pair.offeredLevel] || 2;
    const learnerRank = LEVEL_RANK[pair.wantedLevel] || 1;
    const diff = teacherRank - learnerRank;

    if (diff >= 1) {
      totalPairRatio += 1.0; // Teacher is more experienced than learner
    } else if (diff === 0) {
      totalPairRatio += 0.85; // Peer-level exchange
    } else if (diff === -1) {
      totalPairRatio += 0.45;
    } else {
      totalPairRatio += 0.2;
    }
  }

  const avgRatio = totalPairRatio / pairs.length;
  return {
    score: Math.round(avgRatio * 15 * 10) / 10,
    max: 15,
  };
}

/**
 * 3. Availability Compatibility (Weight: 15%)
 * Compares overlapping days and timeSlots.
 */
function computeAvailabilityScore(userA, userB) {
  const daysA = (userA.availability?.days || []).map(normalizeToken).filter(Boolean);
  const daysB = (userB.availability?.days || []).map(normalizeToken).filter(Boolean);
  const slotsA = (userA.availability?.timeSlots || []).map(normalizeToken).filter(Boolean);
  const slotsB = (userB.availability?.timeSlots || []).map(normalizeToken).filter(Boolean);

  if ((daysA.length === 0 && slotsA.length === 0) || (daysB.length === 0 && slotsB.length === 0)) {
    // Neutral partial score when availability hasn't been configured yet
    return { score: 7.5, max: 15, sharedDays: [], sharedSlots: [] };
  }

  const sharedDays = daysA.filter((d) => daysB.includes(d));
  const sharedSlots = slotsA.filter((s) => slotsB.includes(s));

  let dayRatio = 0.5;
  if (daysA.length > 0 && daysB.length > 0) {
    dayRatio = sharedDays.length / Math.min(daysA.length, daysB.length);
  }

  let slotRatio = 0.5;
  if (slotsA.length > 0 && slotsB.length > 0) {
    slotRatio = sharedSlots.length / Math.min(slotsA.length, slotsB.length);
  }

  const combined = (dayRatio * 0.55 + slotRatio * 0.45) * 15;
  return {
    score: Math.round(Math.min(15, combined) * 10) / 10,
    max: 15,
    sharedDays,
    sharedSlots,
  };
}

/**
 * 4. Location Proximity (Weight: 10%)
 * Preference only — remote/far-apart users still receive a baseline 4/10
 * so strong online skill matches can reach up to 94/100.
 */
function computeLocationScore(userA, userB) {
  const cityA = normalizeToken(userA.location?.city);
  const cityB = normalizeToken(userB.location?.city);
  const stateA = normalizeToken(userA.location?.state);
  const stateB = normalizeToken(userB.location?.state);
  const countryA = normalizeToken(userA.location?.country);
  const countryB = normalizeToken(userB.location?.country);

  const distKm = calculateDistanceKm(
    userA.location?.coordinates,
    userB.location?.coordinates
  );

  if (distKm !== null) {
    if (distKm <= 50) return { score: 10, max: 10, distanceKm: distKm, proximity: 'local' };
    if (distKm <= 300) return { score: 7.5, max: 10, distanceKm: distKm, proximity: 'regional' };
    if (distKm <= 1000) return { score: 5.5, max: 10, distanceKm: distKm, proximity: 'national' };
    return { score: 4, max: 10, distanceKm: distKm, proximity: 'online' };
  }

  if (cityA && cityB && cityA === cityB) {
    return { score: 10, max: 10, distanceKm: null, proximity: 'same-city' };
  }
  if (stateA && stateB && stateA === stateB) {
    return { score: 7.5, max: 10, distanceKm: null, proximity: 'same-state' };
  }
  if (countryA && countryB && countryA === countryB) {
    return { score: 6.5, max: 10, distanceKm: null, proximity: 'same-country' };
  }

  return { score: 4, max: 10, distanceKm: null, proximity: 'online' };
}

/**
 * 5. Common Interests (Weight: 10%)
 * Considers overlapping interests, shared college/organization, and shared skill categories.
 */
function computeInterestsScore(userA, userB) {
  const interestsA = (userA.interests || []).map(normalizeToken).filter(Boolean);
  const interestsB = (userB.interests || []).map(normalizeToken).filter(Boolean);
  const sharedInterests = interestsA.filter((i) => interestsB.includes(i));

  const orgA = normalizeToken(userA.collegeOrOrganization);
  const orgB = normalizeToken(userB.collegeOrOrganization);
  const sameOrg = Boolean(orgA && orgB && orgA === orgB);

  const catsA = new Set(
    [...(userA.teachingSkills || []), ...(userA.learningSkills || [])]
      .map((s) => normalizeToken(s.category))
      .filter((c) => c && c !== 'general')
  );
  const catsB = new Set(
    [...(userB.teachingSkills || []), ...(userB.learningSkills || [])]
      .map((s) => normalizeToken(s.category))
      .filter((c) => c && c !== 'general')
  );
  const sharedCategories = [...catsA].filter((c) => catsB.has(c));

  let score = 0;
  if (sharedInterests.length > 0) {
    score += Math.min(7, sharedInterests.length * 3.5);
  }
  if (sameOrg) {
    score += 3;
  } else if (sharedCategories.length > 0) {
    score += Math.min(3, sharedCategories.length * 1.5);
  }

  // Neutral baseline if neither user listed interests yet
  if (interestsA.length === 0 && interestsB.length === 0 && score === 0) {
    score = 4;
  }

  return {
    score: Math.round(Math.min(10, score) * 10) / 10,
    max: 10,
    sharedInterests,
    sameOrg,
  };
}

/**
 * Build a clear, explainable human-readable summary of why two users match.
 */
function buildExplanation(candidate, skillRes, availRes, locRes, interestRes) {
  const parts = [];

  if (skillRes.isMutual) {
    const learnFromThem = skillRes.candidateCanTeachMe.map((m) => m.offeredSkill).slice(0, 2).join(', ');
    const teachThem = skillRes.iCanTeachCandidate.map((m) => m.offeredSkill).slice(0, 2).join(', ');
    parts.push(
      `Mutual skill swap: ${candidate.name || candidate.username} can teach ${learnFromThem} and wants to learn ${teachThem}.`
    );
  } else if (skillRes.candidateCanTeachMe.length > 0) {
    const skills = skillRes.candidateCanTeachMe.map((m) => m.offeredSkill).slice(0, 2).join(', ');
    parts.push(`${candidate.name || candidate.username} teaches ${skills} that you want to learn.`);
  } else if (skillRes.iCanTeachCandidate.length > 0) {
    const skills = skillRes.iCanTeachCandidate.map((m) => m.offeredSkill).slice(0, 2).join(', ');
    parts.push(`${candidate.name || candidate.username} wants to learn ${skills} that you teach.`);
  } else {
    parts.push('No direct skill overlap yet; matched on profile compatibility.');
  }

  if (availRes.sharedDays.length > 0) {
    parts.push(`Shared availability on ${availRes.sharedDays.join(', ')}.`);
  }
  if (locRes.proximity === 'same-city' || locRes.proximity === 'local') {
    parts.push('Located nearby for optional in-person or local timezone sessions.');
  } else {
    parts.push('Great candidate for online 1-on-1 sessions.');
  }
  if (interestRes.sharedInterests.length > 0) {
    parts.push(`Common interests: ${interestRes.sharedInterests.join(', ')}.`);
  }

  return parts.join(' ');
}

/**
 * Compute full weighted compatibility score (0-100) between currentUser and candidate.
 */
function calculateCompatibility(currentUser, candidate) {
  const skillRes = computeSkillScore(currentUser, candidate);
  const expRes = computeExperienceScore(skillRes);
  const availRes = computeAvailabilityScore(currentUser, candidate);
  const locRes = computeLocationScore(currentUser, candidate);
  const interestRes = computeInterestsScore(currentUser, candidate);

  const rawTotal =
    skillRes.score +
    expRes.score +
    availRes.score +
    locRes.score +
    interestRes.score;

  const compatibilityScore = Math.max(0, Math.min(100, Math.round(rawTotal)));

  return {
    compatibilityScore,
    matchScore: `${compatibilityScore}% Match`,
    isMutualMatch: skillRes.isMutual,
    matchedSkills: {
      youLearn: skillRes.candidateCanTeachMe,
      youTeach: skillRes.iCanTeachCandidate,
    },
    breakdown: {
      skillCompatibility: { score: skillRes.score, weight: 50 },
      experienceCompatibility: { score: expRes.score, weight: 15 },
      availability: { score: availRes.score, weight: 15 },
      locationProximity: { score: locRes.score, weight: 10 },
      commonInterests: { score: interestRes.score, weight: 10 },
    },
    explanation: buildExplanation(candidate, skillRes, availRes, locRes, interestRes),
  };
}

module.exports = {
  calculateCompatibility,
  skillsMatch,
  findSkillOverlaps,
};
