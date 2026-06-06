/**
 * In-memory user store for development.
 * Replace with PostgreSQL / MongoDB in production.
 *
 * Schema:
 * {
 *   id: string (uuid),
 *   email: string,
 *   passwordHash: string,
 *   createdAt: Date,
 *   profile: { age: number, sex: string }
 * }
 */
const users = new Map();

module.exports = {
  findByEmail: (email) => {
    for (const user of users.values()) {
      if (user.email === email.toLowerCase()) return user;
    }
    return null;
  },
  findById: (id) => users.get(id) || null,
  create: (user) => {
    users.set(user.id, user);
    return user;
  },
  updateProfile: (id, profile) => {
    const user = users.get(id);
    if (!user) return null;
    user.profile = { ...user.profile, ...profile };
    return user;
  }
};
