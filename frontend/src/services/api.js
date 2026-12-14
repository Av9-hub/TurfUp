import { pages } from "../config/urls";
export async function api(path, body, method = body ? "POST" : "GET") {
  const token = sessionStorage.token;
  const res = await fetch(import.meta.env.VITE_API_BASE_URL + path, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: "Bearer " + token } : {}),
    },
    body: JSON.stringify(body),
  });
  let data;
  try {
    data = await res.json();
  } catch {
    throw Error("Service unavailable. Please retry.");
  }
  if (res.status === 401 && token && data.code === "SESSION") {
    sessionStorage.removeItem("token");
    window.location.replace(pages.login + "?expired=1");
  }
  if (!res.ok)
    throw Object.assign(Error(data.message), data, { status: res.status });
  return data;
}
