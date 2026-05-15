import { redirect } from "next/navigation";

// /dashboard has no content of its own — redirect to the login page
// so the layout role-detection (admin/staff path) can take effect after login.
export default function DashboardPage() {
  redirect("/login");
}
