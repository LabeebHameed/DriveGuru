import { Mail, Phone } from "lucide-react";
import { initials } from "@/features/student/initials";
import { Appearance, SignOut } from "./profile-controls";

type Account = { name: string; email: string; phone: string | null };

export function ProfileLayout({ user, role, children }: {
  user: Account; role: "Instructor" | "Student"; children: React.ReactNode;
}) {
  return <div className="profile-layout">
    <section className="panel identity">
      <div className="flex items-center gap-4">
        <span aria-hidden className="profile-avatar">{initials(user.name)}</span>
        <div className="min-w-0">
          <h2>{user.name}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{role}</p>
        </div>
      </div>
      <div className="mt-5 grid gap-3 border-t pt-5 text-sm">
        <p><Mail size={16}/>{user.email}</p>
        {user.phone && <p><Phone size={16}/>{user.phone}</p>}
      </div>
    </section>
    <div className="profile-content">{children}</div>
    <section className="panel preferences">
      <h2>Settings</h2>
      <Appearance/>
      <SignOut/>
    </section>
  </div>;
}

export function Metrics({ items }: { items: [string, React.ReactNode][] }) {
  return <dl className="profile-metrics">{items.map(([label, value]) =>
    <div key={label}><dt>{label}</dt><dd>{value}</dd></div>
  )}</dl>;
}
