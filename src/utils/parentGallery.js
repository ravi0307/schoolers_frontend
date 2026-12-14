/** Report reasons shared by the parent gallery form and its contract tests.
 *
 * Keys must match the backend's REPORT_REASONS allow-list exactly.
 */
export const REPORT_REASONS = [
  { value: "incorrect_association", label: "Shows the wrong child" },
  { value: "privacy", label: "Privacy concern" },
  { value: "inappropriate", label: "Inappropriate content" },
  { value: "incorrect_description", label: "Incorrect description" },
  { value: "other", label: "Something else" },
];
