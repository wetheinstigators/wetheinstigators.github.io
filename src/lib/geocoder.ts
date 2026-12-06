export interface AddressHit {
  label: string;
  shortName: string;
  lat: number;
  lng: number;
}

interface PhotonFeature {
  geometry?: { coordinates?: [number, number] };
  properties?: {
    name?: string;
    housenumber?: string;
    street?: string;
    district?: string;
    locality?: string;
    city?: string;
    postcode?: string;
  };
}

function formatPhotonFeature(f: PhotonFeature): AddressHit | null {
  const coords = f.geometry && f.geometry.coordinates;
  if (!coords || coords.length < 2) return null;
  const p = f.properties || {};
  const streetLine = p.housenumber && p.street ? p.housenumber + ' ' + p.street : p.street || '';
  const primary = p.name || streetLine || p.postcode || p.city || 'Selected spot';
  const parts: string[] = [];

  function pushUnique(val?: string) {
    if (!val) return;
    const trimmed = val.trim();
    if (!trimmed) return;
    for (let i = 0; i < parts.length; i++) {
      if (parts[i].toLowerCase() === trimmed.toLowerCase()) return;
    }
    parts.push(trimmed);
  }

  pushUnique(primary);
  if (streetLine && streetLine !== primary) pushUnique(streetLine);
  pushUnique(p.district || p.locality);
  pushUnique(p.city);
  pushUnique(p.postcode);

  return {
    label: parts.slice(0, 3).join(', '),
    shortName: primary.slice(0, 90),
    lat: coords[1],
    lng: coords[0],
  };
}

export async function searchAddresses(
  query: string,
  biasLat?: number,
  biasLng?: number
): Promise<AddressHit[]> {
  const trimmed = query.trim();
  if (trimmed.length < 2) return [];

  function fetchTimed(url: string, ms: number): Promise<Response> {
    return Promise.race([
      fetch(url),
      new Promise<Response>(function (_resolve, reject) {
        setTimeout(function () {
          reject(new Error('timeout'));
        }, ms);
      }),
    ]);
  }

  // Primary: Photon by Komoot (free OSM geocoder with CORS & proximity bias)
  try {
    let url = 'https://photon.komoot.io/api/?q=' + encodeURIComponent(trimmed) + '&limit=5';
    if (typeof biasLat === 'number' && typeof biasLng === 'number') {
      url += '&lat=' + biasLat.toFixed(4) + '&lon=' + biasLng.toFixed(4);
    }
    const res = await fetchTimed(url, 6000);
    if (res.ok) {
      const data = (await res.json()) as { features?: PhotonFeature[] };
      const hits: AddressHit[] = [];
      const features = data.features || [];
      for (let i = 0; i < features.length; i++) {
        const formatted = formatPhotonFeature(features[i]);
        if (formatted) hits.push(formatted);
      }
      if (hits.length > 0) return hits;
    }
  } catch (_e) {
    // fall through to Nominatim
  }

  // Fallback: OpenStreetMap Nominatim
  try {
    const nomUrl =
      'https://nominatim.openstreetmap.org/search?format=json&limit=5&q=' + encodeURIComponent(trimmed);
    const res = await fetchTimed(nomUrl, 6000);
    if (!res.ok) return [];
    const rows = (await res.json()) as Array<{ display_name?: string; lat?: string; lon?: string }>;
    const out: AddressHit[] = [];
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      const lat = Number(r.lat);
      const lng = Number(r.lon);
      if (!r.display_name || isNaN(lat) || isNaN(lng)) continue;
      const segs = r.display_name.split(',').map(function (s) {
        return s.trim();
      });
      out.push({
        label: segs.slice(0, 3).join(', '),
        shortName: (segs[0] || r.display_name).slice(0, 90),
        lat: lat,
        lng: lng,
      });
    }
    return out;
  } catch (_e) {
    return [];
  }
}
