// Keep optional workspace reads aligned with module and permission middleware.
const requirements = {
  rooms: ["rooms", "rooms.view"],
  content: ["content", "content.view"],
  members: ["members", "members.view"],
  invitations: ["members", "members.view"],
  analytics: ["analytics", "analytics.view"],
  "academy-profile": ["courses", "organization.view"],
  instructors: ["courses", "courses.view"],
  courses: ["courses", "courses.view"],
  batches: ["courses", "batches.view"],
  bookings: ["bookings", "bookings.view"],
  promotions: ["promotions", "promotions.view"],
  assignments: ["courses", "courses.view"],
  quizzes: ["courses", "courses.view"],
  announcements: ["announcements", "announcements.view"],
  events: ["calendar", "events.view"],
  tasks: ["calendar", "events.view"]
};

export function canRead(membership, resource) {
  const [module, permission] = requirements[resource];
  return Boolean(membership?.modules?.includes(module) && membership.permissions?.includes(permission));
}
