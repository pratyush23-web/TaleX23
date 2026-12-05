/**
 * Format a User document into a safe public/self payload compatible with
 * both the TaleX backend contract and the existing TaleX React frontend.
 */
function formatUserProfile(userDoc, options = {}) {
  const user =
    typeof userDoc.toObject === 'function' ? userDoc.toObject() : { ...userDoc };

  delete user.passwordHash;
  delete user.__v;

  const primaryTeach = user.teachingSkills?.[0] || null;
  const primaryLearn = user.learningSkills?.[0] || null;
  const locationText =
    user.location?.city ||
    user.location?.formatted ||
    '';

  const serialized = {
    ...user,
    id: String(user._id),
    university: user.collegeOrOrganization || '',
    institution: user.collegeOrOrganization || '',
    locationText,
    teaches: primaryTeach?.name || '',
    teachesEmoji: primaryTeach?.emoji || '🎓',
    wants: primaryLearn?.name || '',
    wantsEmoji: primaryLearn?.emoji || '🔍',
    skillsTeach: (user.teachingSkills || []).map((s) => s.name),
    skillsLearn: (user.learningSkills || []).map((s) => s.name),
    ratingValue: user.rating?.average ?? 0,
    reviewsCount: user.rating?.count ?? 0,
  };

  if (options.includeEmail === false) {
    delete serialized.email;
    delete serialized.blockedUsers;
  }

  return serialized;
}

module.exports = {
  formatUserProfile,
};
