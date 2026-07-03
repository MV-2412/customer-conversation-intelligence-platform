const KEYS = {
  openrouter: "byok_openrouter_key",
  scaledown:  "byok_scaledown_key",
};

const ENV_FALLBACK = {
  openrouter: import.meta.env.VITE_OPENROUTER_API_KEY || "",
  scaledown:  import.meta.env.VITE_SCALEDOWN_API_KEY  || "",
};

export function getKey(name) {
  return localStorage.getItem(KEYS[name]) || ENV_FALLBACK[name] || "";
}

export function setKey(name, value) {
  if (value) localStorage.setItem(KEYS[name], value);
  else localStorage.removeItem(KEYS[name]);
}
