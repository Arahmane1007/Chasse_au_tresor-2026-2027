"use server";

import { activateStaffInvitation } from "@/server/access/staff-invitations";

export async function activateAction(form: FormData) {
  return activateStaffInvitation(form);
}
