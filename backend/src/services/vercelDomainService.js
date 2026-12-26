import axios from "axios";

// Talks to the Vercel API to add / check / remove store domains on the frontend project.
// Needs on Render: VERCEL_TOKEN, VERCEL_PROJECT_ID, and VERCEL_TEAM_ID (only if the project is in a team).

const vercel = axios.create({ baseURL: "https://api.vercel.com", timeout: 20000 });
vercel.interceptors.request.use((config) => {
  config.headers.Authorization = `Bearer ${process.env.VERCEL_TOKEN}`;
  if (process.env.VERCEL_TEAM_ID) {
    config.params = { ...(config.params || {}), teamId: process.env.VERCEL_TEAM_ID };
  }
  return config;
});

const project = () => encodeURIComponent(process.env.VERCEL_PROJECT_ID || "");

export const vercelConfigured = () => !!(process.env.VERCEL_TOKEN && process.env.VERCEL_PROJECT_ID);

export const vercelError = (e) =>
  e.response?.data?.error?.message || e.response?.data?.message || e.message || "Vercel request failed";

// Add a domain to the project. redirectTo = send visitors to another domain (used for www).
export const addProjectDomain = async (name, redirectTo) => {
  const body = { name };
  if (redirectTo) {
    body.redirect = redirectTo;
    body.redirectStatusCode = 308;
  }
  try {
    const { data } = await vercel.post(`/v10/projects/${project()}/domains`, body);
    return data;
  } catch (e) {
    // Already on this project — fine
    if (e.response?.status === 409 && e.response?.data?.error?.code === "domain_already_in_use") {
      const err = new Error("This domain is already connected to another Vercel project.");
      err.inUse = true;
      throw err;
    }
    if (e.response?.status === 409) return getProjectDomain(name);
    throw e;
  }
};

export const getProjectDomain = async (name) => {
  const { data } = await vercel.get(`/v9/projects/${project()}/domains/${encodeURIComponent(name)}`);
  return data; // { name, verified, verification: [...] }
};

export const verifyProjectDomain = async (name) => {
  try {
    const { data } = await vercel.post(`/v9/projects/${project()}/domains/${encodeURIComponent(name)}/verify`);
    return data;
  } catch {
    return getProjectDomain(name);
  }
};

// DNS check — is the record pointing at Vercel yet?
export const getDomainConfig = async (name) => {
  const { data } = await vercel.get(`/v6/domains/${encodeURIComponent(name)}/config`);
  return data; // { misconfigured, recommendedIPv4, recommendedCNAME, ... }
};

export const removeProjectDomain = async (name) => {
  try {
    await vercel.delete(`/v9/projects/${project()}/domains/${encodeURIComponent(name)}`);
  } catch (e) {
    if (e.response?.status !== 404) throw e;
  }
};