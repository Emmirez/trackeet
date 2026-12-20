import { useState } from "react";
import { KeyRound, Eye, EyeOff } from "lucide-react";
import { useMutation } from "@tanstack/react-query";
import { profileAPI } from "../services/api.js";
import toast from "react-hot-toast";

export default function AdminChangePassword() {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [show, setShow] = useState({ current: false, next: false, confirm: false });

  const { mutate: changePassword, isPending } = useMutation({
    mutationFn: profileAPI.changePassword,
    onSuccess: () => {
      toast.success("Password changed successfully!");
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
    },
    onError: (err) =>
      toast.error(err.response?.data?.message || "Failed to change password"),
  });

  const handleSubmit = () => {
    if (!currentPassword || !newPassword || !confirmPassword)
      return toast.error("Please fill in all password fields");
    if (newPassword.length < 8)
      return toast.error("New password must be at least 8 characters");
    if (newPassword !== confirmPassword)
      return toast.error("New passwords do not match");
    changePassword({ currentPassword, newPassword });
  };

  const fields = [
    { key: "current", label: "Current Password", value: currentPassword, set: setCurrentPassword, placeholder: "Enter current password" },
    { key: "next", label: "New Password", value: newPassword, set: setNewPassword, placeholder: "At least 8 characters" },
    { key: "confirm", label: "Confirm New Password", value: confirmPassword, set: setConfirmPassword, placeholder: "Repeat new password" },
  ];

  return (
    <div className="card space-y-4">
      <div className="flex items-center gap-3 mb-2">
        <div className="w-10 h-10 bg-primary/10 rounded-xl flex items-center justify-center">
          <KeyRound size={18} className="text-primary" />
        </div>
        <div>
          <h2 className="font-bold text-dark dark:text-white">Change Password</h2>
          <p className="text-xs text-dark-400">Update your admin login password</p>
        </div>
      </div>

      {fields.map((f) => (
        <div key={f.key}>
          <label className="label">{f.label}</label>
          <div className="relative">
            <input
              type={show[f.key] ? "text" : "password"}
              value={f.value}
              onChange={(e) => f.set(e.target.value)}
              className="input pr-12"
              placeholder={f.placeholder}
              autoComplete={f.key === "current" ? "current-password" : "new-password"}
            />
            <button
              type="button"
              onClick={() => setShow((s) => ({ ...s, [f.key]: !s[f.key] }))}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-dark-400"
            >
              {show[f.key] ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          </div>
        </div>
      ))}

      <button
        onClick={handleSubmit}
        disabled={isPending}
        className="btn btn-primary w-full"
      >
        {isPending ? "Updating..." : "Update Password"}
      </button>
    </div>
  );
}