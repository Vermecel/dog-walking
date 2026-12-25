// How available someone is, in general. Set and seen by admins only (see
// canSetAvailabilityLevel in lib/roles.ts); walker lists put higher levels
// first. Stored in user_profiles.availability_level, NULL until an admin sets
// it. Browser-safe.
//
// 0 available in emergencies only
// 1 available for their weekly walks only
// 2 available for extra walks now and then
// 3 flexible
// 4 actively seeking walks

export const availabilityLevels = [0, 1, 2, 3, 4] as const;
export type AvailabilityLevel = (typeof availabilityLevels)[number];

export function isAvailabilityLevel(value: unknown): value is AvailabilityLevel {
  return (availabilityLevels as readonly unknown[]).includes(value);
}
