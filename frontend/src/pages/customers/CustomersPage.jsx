import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import {
  Users,
  Search,
  Plus,
  X,
  Phone,
  Mail,
  Building2,
  Upload,
  Download,
  CheckCircle,
  Contact,
  Check,
  Trash2,
  ListChecks,
} from "lucide-react";
import { customerAPI } from "../../services/api.js";
import { fmt, getInitials, avatarColor } from "../../utils/helpers.js";
import toast from "react-hot-toast";

// Reads a whole CSV file into rows. Handles "quoted, values", "" escapes and
// line breaks inside quotes (Google Contacts puts addresses on several lines).
const parseCSV = (text) => {
  const rows = [];
  let row = [];
  let cur = "";
  let quoted = false;
  const src = String(text).replace(/^\uFEFF/, "");
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"' && src[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cur += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") {
      row.push(cur.trim());
      cur = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && src[i + 1] === "\n") i++;
      row.push(cur.trim());
      if (row.some((c) => c)) rows.push(row);
      row = [];
      cur = "";
    } else cur += ch;
  }
  row.push(cur.trim());
  if (row.some((c) => c)) rows.push(row);
  return rows;
};

// Excel drops the leading 0 (08012345678 → 8012345678) — put it back.
// Google puts several numbers in one cell ("0801... ::: 0902...") — take the first.
// +234 numbers are saved as 0... so duplicates are spotted.
const fixPhone = (p = "") => {
  let n = String(p).split(":::")[0].replace(/[^\d+]/g, "");
  if (/^\+?234\d{10}$/.test(n)) n = "0" + n.slice(-10); // +2348012345678 → 08012345678
  if (/^[789]\d{9}$/.test(n)) n = "0" + n;
  return n;
};

// Finds the right columns in Trackeet's template, Google Contacts (old and new)
// and Outlook CSV exports.
const findColumns = (headers) => {
  const h = headers.map((x) => x.toLowerCase().trim());
  const find = (test) => h.findIndex(test);
  const isLabel = (x) => x.includes("label") || x.includes("type");

  return {
    full: find((x) => ["name", "full name", "display name", "customer name"].includes(x)),
    first: find((x) => x === "first name" || x === "given name"),
    middle: find((x) => x === "middle name" || x === "additional name"),
    last: find((x) => x === "last name" || x === "family name" || x === "surname"),
    loose: find(
      (x) =>
        x.includes("name") &&
        !/business|organi[sz]ation|company|file as|phonetic|nick|first|last|given|family|middle|additional|yomi/.test(x),
    ),
    phone: (() => {
      const value = find((x) => (x.includes("phone") || x.includes("mobile")) && x.includes("value"));
      if (value !== -1) return value;
      const mobile = find((x) => x.includes("mobile") && !isLabel(x));
      if (mobile !== -1) return mobile;
      return find((x) => (x.includes("phone") || x.includes("tel") || x === "number") && !isLabel(x));
    })(),
    email: (() => {
      const value = find((x) => (x.includes("e-mail") || x.includes("email")) && x.includes("value"));
      if (value !== -1) return value;
      return find((x) => (x.includes("e-mail") || x.includes("email")) && !isLabel(x));
    })(),
    business: find(
      (x) =>
        x.includes("business") ||
        x === "company" ||
        x === "organization name" ||
        x === "organisation name" ||
        x === "organization 1 - name",
    ),
  };
};

export default function CustomersPage() {
  const [search, setSearch] = useState("");
  const [showModal, setShowModal] = useState(false);
  const qc = useQueryClient();
  const [showImport, setShowImport] = useState(false);
  const [csvData, setCsvData] = useState([]);
  const [csvError, setCsvError] = useState("");
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState(null);

  // Select & delete many
  const [selectMode, setSelectMode] = useState(false);
  const [selected, setSelected] = useState(() => new Set());
  const [confirmBulk, setConfirmBulk] = useState(false);

  const exitSelect = () => {
    setSelectMode(false);
    setSelected(new Set());
    setConfirmBulk(false);
  };
  const toggleSelect = (id) =>
    setSelected((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });

  const { mutate: deleteMany, isPending: deletingMany } = useMutation({
    mutationFn: (ids) => customerAPI.deleteMany(ids),
    onSuccess: (res) => {
      const n = res.data?.deleted ?? selected.size;
      toast.success(`${n} customer${n === 1 ? "" : "s"} deleted`);
      qc.invalidateQueries(["customers"]);
      exitSelect();
    },
    onError: (err) => toast.error(err.response?.data?.message || "Couldn't delete customers"),
  });

  const { mutate: importCustomers } = useMutation({
    mutationFn: customerAPI.import,
    onSuccess: (res) => {
      setImportResult(res.data);
      qc.invalidateQueries(["customers"]);
    },
    onError: (err) =>
      toast.error(err.response?.data?.message || "Import failed"),
  });

  const handleVCFUpload = (file) => {
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const text = ev.target.result;
        const contacts = [];
        const vcards = text.split("BEGIN:VCARD").filter((v) => v.trim());

        vcards.forEach((vcard) => {
          const getName = () => {
            const fn = vcard.match(/FN[^:]*:(.+)/i);
            const n = vcard.match(/N[^:]*:(.+)/i);
            if (fn) return fn[1].trim();
            if (n) {
              const parts = n[1]
                .split(";")
                .map((p) => p.trim())
                .filter(Boolean);
              return parts.reverse().join(" ").trim();
            }
            return "";
          };

          const getPhone = () => {
            const phones = vcard.match(/TEL[^:]*:(.+)/gi);
            if (!phones) return "";
            return phones[0]
              .replace(/TEL[^:]*:/i, "")
              .trim()
              .replace(/\s/g, "");
          };

          const getEmail = () => {
            const email = vcard.match(/EMAIL[^:]*:(.+)/i);
            return email ? email[1].trim() : "";
          };

          const getOrg = () => {
            const org = vcard.match(/ORG[^:]*:(.+)/i);
            return org ? org[1].trim() : "";
          };

          const name = getName();
          const phone = getPhone();

          if (name || phone) {
            contacts.push({
              name,
              phone: fixPhone(phone),
              email: getEmail(),
              businessName: getOrg(),
            });
          }
        });

        if (contacts.length === 0) {
          setCsvError("No contacts found in VCF file");
          setCsvData([]);
          return;
        }

        setCsvData(contacts);
        setCsvError("");
        toast.success(`Found ${contacts.length} contacts!`);
      } catch (err) {
        setCsvError("Failed to parse VCF file");
        setCsvData([]);
      }
    };
    reader.readAsText(file);
  };

  // Phone contact picker (Chrome on Android). Not available on iPhone or desktop.
  const canPickContacts =
    typeof window !== "undefined" &&
    "contacts" in navigator &&
    "ContactsManager" in window;

  const handlePickContacts = async () => {
    try {
      const picked = await navigator.contacts.select(["name", "tel", "email"], {
        multiple: true,
      });
      const contacts = picked
        .map((c) => ({
          name: (c.name?.[0] || "").trim(),
          phone: fixPhone(c.tel?.[0]),
          email: (c.email?.[0] || "").trim(),
          businessName: "",
        }))
        .filter((c) => c.name || c.phone);
      if (!contacts.length) return;

      // Add to anything already picked, without repeating a phone number
      setCsvData((prev) => {
        const seen = new Set(prev.map((r) => r.phone));
        return [
          ...prev,
          ...contacts.filter((c) => !c.phone || !seen.has(c.phone)),
        ];
      });
      setCsvError("");
      toast.success(
        `Added ${contacts.length} contact${contacts.length > 1 ? "s" : ""}`,
      );
    } catch {
      // Owner closed the picker — nothing to do
    }
  };

  const handleCSVUpload = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    e.target.value = ""; // lets the same file be picked again

    if (file.name.toLowerCase().endsWith(".vcf")) {
      handleVCFUpload(file);
      return;
    }

    if (!file.name.toLowerCase().endsWith(".csv"))
      return toast.error("Please upload a .csv or .vcf file");

    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const table = parseCSV(ev.target.result);
        if (table.length < 2) {
          setCsvError("The file is empty");
          setCsvData([]);
          return;
        }

        const col = findColumns(table[0]);
        const hasName = col.full !== -1 || col.first !== -1 || col.last !== -1 || col.loose !== -1;
        if (!hasName || col.phone === -1) {
          setCsvError(
            'Couldn\'t find name and phone columns. Use our template, or export from Google Contacts as "Google CSV" or "vCard".',
          );
          setCsvData([]);
          return;
        }

        const cell = (row, i) => (i !== -1 ? row[i] || "" : "");
        const rows = table
          .slice(1)
          .map((r) => {
            const businessName = cell(r, col.business);
            let name = cell(r, col.full);
            if (!name) {
              name = [cell(r, col.first), cell(r, col.middle), cell(r, col.last)]
                .filter(Boolean)
                .join(" ");
            }
            if (!name) name = cell(r, col.loose);
            if (!name) name = businessName;
            return {
              name: name.trim(),
              phone: fixPhone(cell(r, col.phone)),
              email: cell(r, col.email).split(":::")[0].trim(),
              businessName,
            };
          })
          .filter((r) => r.name || r.phone);

        if (!rows.length) {
          setCsvError("No contacts found in this file");
          setCsvData([]);
          return;
        }

        setCsvData(rows);
        setCsvError("");
        toast.success(`Found ${rows.length} contacts!`);
      } catch (err) {
        setCsvError("Failed to read the CSV file");
        setCsvData([]);
      }
    };
    reader.readAsText(file);
  };

  const handleImport = async () => {
    if (!csvData.length) return toast.error("No data to import");
    setImporting(true);
    try {
      const res = await customerAPI.import({ customers: csvData });
      setImportResult(res.data);
      qc.invalidateQueries(["customers"]);
    } catch (err) {
      toast.error(err.response?.data?.message || "Import failed");
    } finally {
      setImporting(false);
    }
  };

  const { data, isLoading } = useQuery({
    queryKey: ["customers"],
    queryFn: () => customerAPI.getAll().then((r) => r.data),
  });
  const customers = (data?.customers || []).filter(
    (c) =>
      c.name?.toLowerCase().includes(search.toLowerCase()) ||
      c.phone?.includes(search),
  );
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm();

  const { mutate: create, isPending } = useMutation({
    mutationFn: customerAPI.create,
    onSuccess: () => {
      toast.success("Customer added!");
      qc.invalidateQueries(["customers"]);
      setShowModal(false);
      reset();
    },
    onError: (e) => toast.error(e.response?.data?.message || "Failed"),
  });

  return (
    <div className="space-y-5 animate-fade-in">
      <div className="section-header">
        <div className="flex items-center gap-2 w-full sm:w-auto sm:justify-end">
          {(data?.customers || []).length > 0 && (
            <button
              onClick={() => (selectMode ? exitSelect() : setSelectMode(true))}
              className={`btn btn-sm flex-1 sm:flex-none justify-center whitespace-nowrap px-2 sm:px-4 text-[13px] sm:text-sm ${
                selectMode
                  ? "btn-primary"
                  : "btn-ghost border border-dark-200 dark:border-gray-700"
              }`}
            >
              {selectMode ? <X size={16} /> : <ListChecks size={16} />}
              {selectMode ? "Cancel" : "Select"}
            </button>
          )}
          <button
            onClick={() => setShowImport(true)}
            className="btn btn-ghost btn-sm flex-1 sm:flex-none justify-center whitespace-nowrap px-2 sm:px-4 text-[13px] sm:text-sm border border-dark-200 dark:border-gray-700"
          >
            <Upload size={16} /> Import
          </button>
          <button
            onClick={() => setShowModal(true)}
            className="btn btn-primary btn-sm flex-[1.3] sm:flex-none justify-center whitespace-nowrap px-2 sm:px-4 text-[13px] sm:text-sm"
          >
            <Plus size={16} /> Add Contact
          </button>
        </div>
      </div>
      <div className="relative">
        <Search
          size={16}
          className="absolute left-3.5 top-1/2 -translate-y-1/2 text-dark-400"
        />
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search customers..."
          className="input pl-10"
        />
      </div>
      <div className="card p-0 overflow-hidden">
        {isLoading ? (
          <div className="p-4 space-y-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="skeleton h-16" />
            ))}
          </div>
        ) : customers.length === 0 ? (
          <div className="empty-state p-10">
            <Users size={48} className="text-dark-200" />
            <p className="font-semibold text-dark dark:text-white">
              No customers yet
            </p>
            <button
              onClick={() => setShowImport(true)}
              className="btn btn-ghost border border-dark-200 dark:border-gray-700 btn-sm"
            >
              <Upload size={16} /> Import
            </button>
            <button
              onClick={() => setShowModal(true)}
              className="btn btn-primary btn-sm mt-2"
            >
              <Plus size={16} />
              Add Customer
            </button>
          </div>
        ) : (
          <div className="divide-y divide-dark-100 dark:divide-gray-700/30">
            {customers.map((c) => {
              const isSelected = selected.has(c._id);
              const Row = selectMode ? "button" : Link;
              const rowProps = selectMode
                ? { type: "button", onClick: () => toggleSelect(c._id) }
                : { to: `/dashboard/customers/${c._id}` };
              return (
              <Row
                key={c._id}
                {...rowProps}
                className={`w-full text-left flex items-center gap-3 p-4 transition-colors group ${
                  isSelected
                    ? "bg-primary-light/60 dark:bg-primary/10"
                    : "hover:bg-gray-50 dark:hover:bg-gray-800/20"
                }`}
              >
                {selectMode ? (
                  <div
                    className={`w-11 h-11 rounded-full flex items-center justify-center flex-shrink-0 border-2 transition-all ${
                      isSelected
                        ? "bg-primary border-primary text-white"
                        : "border-dark-200 dark:border-gray-600"
                    }`}
                  >
                    {isSelected && <Check size={20} />}
                  </div>
                ) : (
                  <div
                    className={`avatar w-11 h-11 text-sm flex-shrink-0 ${avatarColor(c.name || "")}`}
                  >
                    {getInitials(c.name || "?")}
                  </div>
                )}
                <div className="flex-1 min-w-0">
                  <p className="font-semibold text-sm text-dark dark:text-white">
                    {c.name}
                  </p>
                  <p className="text-xs text-dark-400">
                    {c.phone} · {c.totalInvoices || 0} invoices
                  </p>
                </div>
                <div className="text-right flex-shrink-0">
                  <p className="font-bold text-dark dark:text-white text-sm">
                    {fmt.naira(c.totalSpent)}
                  </p>
                  {c.outstandingBalance > 0 && (
                    <p className="text-xs text-danger font-medium">
                      Owes {fmt.naira(c.outstandingBalance)}
                    </p>
                  )}
                </div>
              </Row>
              );
            })}
          </div>
        )}
      </div>

      {/* Select & delete bar */}
      {selectMode && (
        <div className="fixed left-4 right-4 bottom-20 lg:bottom-6 lg:left-auto lg:right-8 lg:w-[420px] z-40">
          <div className="bg-white dark:bg-surface rounded-2xl shadow-2xl ring-1 ring-dark-200 dark:ring-gray-700 p-3 flex items-center gap-2">
            <div className="flex-1 min-w-0">
              <p className="text-sm font-bold text-dark dark:text-white">
                {selected.size} selected
              </p>
              <button
                type="button"
                onClick={() =>
                  setSelected(
                    selected.size === customers.length && customers.length > 0
                      ? new Set()
                      : new Set(customers.map((c) => c._id)),
                  )
                }
                className="text-xs font-semibold text-primary"
              >
                {selected.size === customers.length && customers.length > 0
                  ? "Unselect all"
                  : `Select all (${customers.length})`}
              </button>
            </div>
            <button
              type="button"
              disabled={!selected.size}
              onClick={() => setConfirmBulk(true)}
              className="btn btn-sm bg-danger text-white hover:opacity-90 disabled:opacity-40"
            >
              <Trash2 size={15} /> Delete
            </button>
          </div>
        </div>
      )}

      {/* Confirm delete many */}
      {confirmBulk && (
        <div
          className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4"
          onClick={() => !deletingMany && setConfirmBulk(false)}
        >
          <div
            className="bg-white dark:bg-surface rounded-3xl w-full max-w-sm p-6 text-center space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-14 h-14 rounded-full bg-danger-light flex items-center justify-center mx-auto">
              <Trash2 size={26} className="text-danger" />
            </div>
            <div>
              <h3 className="font-bold text-dark dark:text-white">
                Delete {selected.size} customer{selected.size === 1 ? "" : "s"}?
              </h3>
              <p className="text-sm text-dark-400 mt-1">
                This can't be undone. Invoices you've already sent to them won't be deleted.
              </p>
            </div>
            <div className="flex gap-2">
              <button
                onClick={() => setConfirmBulk(false)}
                disabled={deletingMany}
                className="btn btn-ghost flex-1"
              >
                Keep them
              </button>
              <button
                onClick={() => deleteMany([...selected])}
                disabled={deletingMany}
                className="btn flex-1 bg-danger text-white hover:opacity-90"
              >
                {deletingMany ? "Deleting..." : "Delete"}
              </button>
            </div>
          </div>
        </div>
      )}

      {showModal && (
        <div className="modal-backdrop" onClick={() => setShowModal(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2 className="font-bold text-dark dark:text-white">
                Add Customer
              </h2>
              <button
                onClick={() => setShowModal(false)}
                className="btn btn-ghost p-2"
              >
                <X size={20} />
              </button>
            </div>
            <form
              onSubmit={handleSubmit(create)}
              className="modal-body space-y-4"
            >
              <div>
                <label className="input-label">Full Name *</label>
                <div className="relative">
                  <Users
                    size={15}
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-dark-400"
                  />
                  <input
                    {...register("name", { required: true })}
                    placeholder="Customer name"
                    className={`input pl-9 ${errors.name ? "border-danger" : ""}`}
                  />
                </div>
              </div>
              <div>
                <label className="input-label">Phone Number *</label>
                <div className="relative">
                  <Phone
                    size={15}
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-dark-400"
                  />
                  <input
                    {...register("phone", { required: true })}
                    placeholder="+234 800 000 0000"
                    className={`input pl-9 ${errors.phone ? "border-danger" : ""}`}
                  />
                </div>
              </div>
              <div>
                <label className="input-label">Email (optional)</label>
                <div className="relative">
                  <Mail
                    size={15}
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-dark-400"
                  />
                  <input
                    {...register("email")}
                    type="email"
                    placeholder="customer@email.com"
                    className="input pl-9"
                  />
                </div>
              </div>
              <div>
                <label className="input-label">Business Name (optional)</label>
                <div className="relative">
                  <Building2
                    size={15}
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-dark-400"
                  />
                  <input
                    {...register("businessName")}
                    placeholder="Business name"
                    className="input pl-9"
                  />
                </div>
              </div>
            </form>
            <div className="modal-footer">
              <button
                onClick={() => setShowModal(false)}
                className="btn btn-ghost"
              >
                Cancel
              </button>
              <button
                onClick={handleSubmit(create)}
                disabled={isPending}
                className="btn btn-primary"
              >
                {isPending ? (
                  <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                ) : (
                  "Add Customer"
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {showImport && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-end sm:items-center justify-center p-4">
          <div className="bg-white dark:bg-surface rounded-3xl shadow-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between p-5 border-b border-dark-200 dark:border-gray-700 sticky top-0 bg-white dark:bg-surface">
              <div>
                <h3 className="font-bold text-dark dark:text-white">
                  Import Customers
                </h3>
                <p className="text-xs text-dark-400">
                  Pick from your phone contacts or upload a file
                </p>
              </div>
              <button
                onClick={() => {
                  setShowImport(false);
                  setCsvData([]);
                  setImportResult(null);
                  setCsvError("");
                }}
                className="p-2 rounded-xl hover:bg-gray-100 dark:hover:bg-gray-800"
              >
                <X size={18} className="text-dark-400" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              {importResult ? (
                // Results screen
                <div className="text-center space-y-4">
                  <div className="w-16 h-16 bg-success-light rounded-full flex items-center justify-center mx-auto">
                    <CheckCircle size={32} className="text-success" />
                  </div>
                  <h3 className="font-bold text-dark dark:text-white">
                    Import Complete!
                  </h3>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="p-3 bg-success-light rounded-xl">
                      <p className="text-2xl font-black text-success">
                        {importResult.imported}
                      </p>
                      <p className="text-xs text-dark-400">Imported</p>
                    </div>
                    <div className="p-3 bg-warning-light rounded-xl">
                      <p className="text-2xl font-black text-warning">
                        {importResult.skipped}
                      </p>
                      <p className="text-xs text-dark-400">Skipped</p>
                    </div>
                  </div>
                  {importResult.errors?.length > 0 && (
                    <div className="p-3 bg-gray-50 dark:bg-dark rounded-xl text-left max-h-32 overflow-y-auto">
                      <p className="text-xs font-semibold text-dark-400 mb-1">
                        Details:
                      </p>
                      {importResult.errors.map((e, i) => (
                        <p key={i} className="text-xs text-dark-400">
                          {e}
                        </p>
                      ))}
                    </div>
                  )}
                  <button
                    onClick={() => {
                      setShowImport(false);
                      setCsvData([]);
                      setImportResult(null);
                    }}
                    className="btn btn-primary w-full"
                  >
                    Done
                  </button>
                </div>
              ) : (
                <>
                  {/* Pick straight from phone contacts (Android Chrome) */}
                  {canPickContacts && (
                    <>
                      <button
                        type="button"
                        onClick={handlePickContacts}
                        className="w-full flex items-center gap-3 p-4 rounded-2xl bg-primary text-white text-left shadow-lg hover:opacity-95 transition"
                      >
                        <div className="w-11 h-11 rounded-xl bg-white/20 flex items-center justify-center flex-shrink-0">
                          <Contact size={22} />
                        </div>
                        <div>
                          <p className="font-bold text-sm">Choose from phone contacts</p>
                          <p className="text-xs text-white/80">
                            Tick as many as you want and add them at once
                          </p>
                        </div>
                      </button>
                      <div className="flex items-center gap-3 text-xs text-dark-400">
                        <span className="flex-1 h-px bg-dark-200 dark:bg-gray-700" />
                        or upload a file
                        <span className="flex-1 h-px bg-dark-200 dark:bg-gray-700" />
                      </div>
                    </>
                  )}

                  {/* CSV format guide */}
                  <div className="p-3 bg-primary-light dark:bg-primary/10 rounded-xl">
                    <p className="text-xs font-semibold text-primary mb-2">
                      📋 Supported formats:
                    </p>
                    <div className="space-y-1">
                      <p className="text-xs text-dark-500">
                        <strong>.csv</strong> — from Excel or Google Sheets
                      </p>
                      <p className="text-xs text-dark-500">
                        <strong>.vcf</strong> — from phone contacts
                        (Android/iPhone)
                      </p>
                    </div>
                    <p className="text-xs text-dark-400 mt-2">
                      From Google Contacts: <strong>contacts.google.com</strong> → Export →{" "}
                      <strong>vCard</strong> or <strong>Google CSV</strong>
                    </p>
                  </div>

                  {/* Download template */}
                  <button
                    onClick={() => {
                      const csv =
                        "\uFEFF" + // lets Excel read ₦, accents and emojis correctly
                        [
                          "name,phone,email,businessName",
                          "Amaka Obi,08012345678,amaka@gmail.com,Amaka Fashion",
                          '"Tunde Bakare",08098765432,,"Bakare Foods, Warri"',
                        ].join("\r\n");
                      const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
                      const url = URL.createObjectURL(blob);
                      const a = document.createElement("a");
                      a.href = url;
                      a.download = "trackeet-customers-template.csv";
                      document.body.appendChild(a); // needed on some phones/browsers
                      a.click();
                      a.remove();
                      setTimeout(() => URL.revokeObjectURL(url), 1000);
                    }}
                    className="btn btn-ghost border border-dark-200 dark:border-gray-700 btn-sm w-full"
                  >
                    <Download size={14} /> Download CSV Template
                  </button>

                  {/* Upload area */}
                  <div
                    onClick={() =>
                      document.getElementById("csv-upload").click()
                    }
                    className="border-2 border-dashed border-dark-200 dark:border-gray-600 rounded-2xl p-8 text-center cursor-pointer hover:border-primary hover:bg-primary-light/20 transition-all"
                  >
                    <Upload size={32} className="text-dark-300 mx-auto mb-2" />
                    <p className="text-sm font-semibold text-dark dark:text-white">
                      Click to upload CSV or VCF file
                    </p>
                    <p className="text-xs text-dark-400 mt-1">
                      CSV from Excel · VCF from phone contacts
                    </p>
                    <input
                      id="csv-upload"
                      type="file"
                      accept=".csv,.vcf"
                      className="hidden"
                      onChange={handleCSVUpload}
                    />
                  </div>

                  {csvError && (
                    <div className="p-3 bg-danger-light rounded-xl">
                      <p className="text-xs text-danger font-semibold">
                        {csvError}
                      </p>
                    </div>
                  )}

                  {/* Preview */}
                  {csvData.length > 0 && (
                    <div>
                      <p className="text-sm font-semibold text-dark dark:text-white mb-2">
                        Preview — {csvData.length} customers found
                      </p>
                      <div className="max-h-48 overflow-y-auto border border-dark-200 dark:border-gray-700 rounded-xl overflow-hidden">
                        <table className="w-full text-xs">
                          <thead>
                            <tr className="bg-gray-50 dark:bg-dark">
                              <th className="text-left p-2 text-dark-400">
                                Name
                              </th>
                              <th className="text-left p-2 text-dark-400">
                                Phone
                              </th>
                              <th className="text-left p-2 text-dark-400">
                                Email
                              </th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-dark-100 dark:divide-gray-700">
                            {csvData.slice(0, 10).map((row, i) => (
                              <tr key={i}>
                                <td className="p-2 text-dark dark:text-white font-semibold">
                                  {row.name || "—"}
                                </td>
                                <td className="p-2 text-dark-400">
                                  {row.phone || "—"}
                                </td>
                                <td className="p-2 text-dark-400">
                                  {row.email || "—"}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                        {csvData.length > 10 && (
                          <p className="text-xs text-dark-400 text-center p-2">
                            +{csvData.length - 10} more customers
                          </p>
                        )}
                      </div>

                      <button
                        onClick={handleImport}
                        disabled={importing}
                        className="btn btn-primary w-full mt-3 py-3"
                      >
                        {importing ? (
                          "Importing..."
                        ) : (
                          <>
                            <Upload size={16} /> Import {csvData.length}{" "}
                            Customers
                          </>
                        )}
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
