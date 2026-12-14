export const links = {
  openMeteo: "https://open-meteo.com/",
  weatherApi: "https://www.weatherapi.com/",
  osm: "https://www.openstreetmap.org/copyright",
  geoapify: "https://www.geoapify.com/",
};
export const pages = {
  home: "/",
  login: "/login",
  register: "/register",
  owner: "/owner",
  bookings: "/bookings",
  details: "/turf/:id",
  turf: (id) => "/turf/" + id,
};
const turfs = "/turfs",
  bookings = "/bookings";
export const endpoints = {
  me: "/auth/me",
  register: "/auth/register",
  login: "/auth/login",
  becomeOwner: "/auth/become-owner",
  myBookings: "/bookings/my",
  ownerTurfs: "/owner/turfs",
  ownerStats: "/owner/stats",
  ownerBookings: "/owner/bookings",
  bookings,
  listing: (id) => (id ? turfs + "/" + id : turfs),
  status: (id) => turfs + "/" + id + "/status",
  slots: (id, date) => turfs + "/" + id + "/slots?date=" + date,
  search: (query) => turfs + "?search=" + encodeURIComponent(query),
  preview: (id) => bookings + "/" + id + "/refund-preview",
  cancel: (id) => bookings + "/" + id + "/cancel",
};
