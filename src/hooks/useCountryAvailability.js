import { useEffect, useState } from "react";
import axios from "axios";
import { API_BASE_URL } from "../config/api";

/*
 * Countries where applications have not opened yet, from the server (APPLICATIONS_CLOSED_COUNTRIES).
 * Until the server answers, and if it cannot be reached, Zambia is treated as closed: the server
 * refuses Zambian applications anyway, so this only decides what the applicant is shown.
 */
const DEFAULT_CLOSED = [{ country: "Zambia", opensText: "early 2027" }];

let cached = null;

export function findClosedCountry(closedCountries, country) {
  const key = String(country || "").trim().toLowerCase();
  if (!key) return null;
  return (closedCountries || []).find((item) => item.country.toLowerCase() === key) || null;
}

export default function useCountryAvailability() {
  const [closedCountries, setClosedCountries] = useState(() => cached || DEFAULT_CLOSED);

  useEffect(() => {
    if (cached) return undefined;
    const controller = new AbortController();
    axios
      .get(`${API_BASE_URL}/api/registrations/country-availability`, { signal: controller.signal })
      .then((response) => {
        if (!Array.isArray(response.data?.closedCountries)) return;
        cached = response.data.closedCountries;
        setClosedCountries(cached);
      })
      .catch(() => { /* keep the default */ });
    return () => controller.abort();
  }, []);

  return closedCountries;
}
