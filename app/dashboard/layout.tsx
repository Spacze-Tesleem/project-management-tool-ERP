"use client";
import type React from "react";
import { useState, useEffect } from "react";
import { usePathname } from "next/navigation";
import { ErpSidebar } from "../component/sidebar";
import { SidebarProvider } from "@/components/ui/sidebar";
import { API_BASE_URL, getStoredToken } from "../utils/auth";

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [role, setRole] = useState<"admin" | "staff" | null>(null);
  const [user, setUser] = useState<{
    name: string;
    email: string;
    avatar?: string;
  } | null>(null);

  useEffect(() => {
    if (pathname.includes("/admin")) {
      setRole("admin");
    } else if (pathname.includes("/staff")) {
      setRole("staff");
    }
  }, [pathname]);

  // Fetch user profile using the stored Bearer token
  useEffect(() => {
    async function fetchProfile() {
      const token = getStoredToken();
      if (!token) return;

      try {
        const res = await fetch(`${API_BASE_URL}/api/auth/me`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.ok) {
          const data = await res.json();
          setUser(data.user);
        }
      } catch {
        // Non-fatal — sidebar renders with fallback values
      }
    }
    fetchProfile();
  }, []);

  // Fallback so the sidebar never blocks rendering while the profile loads
  const displayUser = user ?? { name: "User", email: "" };

  if (!role) return null;

  return (
    <SidebarProvider>
      <ErpSidebar user={displayUser} role={role} />
      <div className="flex flex-col flex-1 overflow-hidden">
        <main className="flex-1 overflow-y-auto p-4 md:p-6">{children}</main>
      </div>
    </SidebarProvider>
  );
}
