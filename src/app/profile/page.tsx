import { ProfileForm } from "./ProfileForm";
import { getProfile } from "@/lib/repo";

export default function ProfilePage() {
  const me = getProfile();
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Your background</h1>
        <p className="mt-1 max-w-2xl text-muted">
          Upload your CV or paste it. We pull out the facts we'll match on: where you studied, where you've worked,
          what you've built. Check them, they're the only things your emails will say about you.
        </p>
      </div>
      <ProfileForm initial={me} />
    </div>
  );
}
