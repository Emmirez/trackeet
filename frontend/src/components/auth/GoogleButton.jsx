import { useEffect, useRef, useState } from "react";

const CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID;
let scriptPromise = null;

// Loads Google's sign-in script once for the whole app
const loadGoogle = () => {
  if (window.google?.accounts?.id) return Promise.resolve();
  if (!scriptPromise) {
    scriptPromise = new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = "https://accounts.google.com/gsi/client";
      s.async = true;
      s.defer = true;
      s.onload = resolve;
      s.onerror = () => {
        scriptPromise = null;
        reject(new Error("Google script failed"));
      };
      document.head.appendChild(s);
    });
  }
  return scriptPromise;
};

// text: "continue_with" | "signin_with" | "signup_with"
export default function GoogleButton({ onCredential, text = "continue_with", disabled = false }) {
  const boxRef = useRef(null);
  const cbRef = useRef(onCredential);
  cbRef.current = onCredential;
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!CLIENT_ID) return;
    let cancelled = false;
    loadGoogle()
      .then(() => {
        if (cancelled || !boxRef.current) return;
        window.google.accounts.id.initialize({
          client_id: CLIENT_ID,
          callback: (r) => r?.credential && cbRef.current?.(r.credential),
          ux_mode: "popup",
          cancel_on_tap_outside: true,
        });
        boxRef.current.innerHTML = "";
        const width = Math.min(Math.max(boxRef.current.offsetWidth, 200), 400);
        window.google.accounts.id.renderButton(boxRef.current, {
          theme: "outline",
          size: "large",
          shape: "pill",
          text,
          width,
          logo_alignment: "center",
        });
      })
      .catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
    };
  }, [text]);

  if (!CLIENT_ID) return null;
  if (failed)
    return (
      <p className="text-xs text-center text-dark-400">
        Google sign-in couldn't load. Please use your email instead.
      </p>
    );

  return (
    <div className={`w-full min-h-[44px] ${disabled ? "pointer-events-none opacity-60" : ""}`}>
      <div ref={boxRef} className="w-full flex justify-center" />
    </div>
  );
}