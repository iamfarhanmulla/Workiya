// The setup checklist's steps, in the order the backend sends them.
export const CHECKLIST_TEXT = Object.freeze({
  ADMIN_JOINED: ["Company Admin joined", "The admin accepted the invite and set a password"],
  INDUSTRY_SET: ["Industry chosen", "Client types, fields and words for their industry"],
  PEOPLE_ADDED: ["People added", "At least one manager or employee"],
  CLIENTS_ADDED: ["Clients added", "Doctors, shops or customers to visit"],
  FIRST_VISIT: ["First visit completed", "Someone has finished a visit"],
});

export const doneCount = (steps) => steps.filter((s) => s.done).length;
