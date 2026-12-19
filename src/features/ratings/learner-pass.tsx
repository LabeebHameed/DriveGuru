import { Logo } from "@/components/logo";
import { initials } from "@/features/student/initials";

type Details = {
  name: string;
  course: string;
  completed: number;
  total: number | null;
  serial: string;
  photo: string | null;
};

export function LearnerPass({ profile }: { profile: Details }) {
  const { name, course, completed, total, serial, photo } = profile;
  return <div className="rounded-2xl bg-muted p-5">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <Logo/>
      <span className="text-xs font-medium text-primary">Learner pass</span>
    </div>
    <div className="my-6 text-center">
      <div className="mx-auto mb-4 grid size-24 place-items-center overflow-hidden rounded-full bg-accent-tint text-3xl font-semibold text-primary">
        {photo ? <svg viewBox="0 0 96 96" aria-hidden="true" className="size-full">
          <image href={photo} width="96" height="96" preserveAspectRatio="xMidYMid slice"/>
        </svg> : initials(name)}
      </div>
      <p className="text-xl font-semibold tracking-tight wrap-anywhere">{name}</p>
      <p className="mt-1 text-sm text-muted-foreground">{course}</p>
    </div>
    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-dashed pt-4 text-xs">
      <span className="font-mono">DG–{serial}</span>
      <span>{completed}{total ? " of " + total : ""} lessons done</span>
    </div>
  </div>;
}
