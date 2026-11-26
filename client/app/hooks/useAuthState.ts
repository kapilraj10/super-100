import { useEffect, useState } from "react";
import { useSelector } from "react-redux";

// The server always renders as "logged out, not checked yet". If a page
// branched on the Redux user during hydration, a fast /me response would make
// the client's first render differ from the server HTML (React #418/#423).
// `ready` stays false until the component has mounted AND the first /me check
// finished, so the first client render always matches the server.
export default function useAuthState() {
  const { user, authChecked } = useSelector((state: any) => state.auth);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const ready = mounted && Boolean(authChecked || user);
  return { ready, user: ready ? user : "" };
}
