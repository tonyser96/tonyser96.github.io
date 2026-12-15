export interface Physical {
  name: string;
  lat: number;
  lon: number;
}

/** One unique server location (a city), merged from all of its hostnames. */
export interface Server {
  id: number;
  city: string;
  cc: string;
  country: string;
  lat: number;
  lon: number;
  load: number;
  types: string[];
  host: string;
  virtual: boolean;
  staticCount: number;
  phys?: Physical;
}

/** [name, countryCode, lat, lon, kind, importance]; kind 0 city, 1 region, 2 country */
export type PlaceRow = [string, string, number, number, number, number];

export interface Place {
  name: string;
  lat: number;
  lon: number;
  /** 0 city, 1 region, 2 country, 3 dropped pin or looked-up place */
  kind: number;
}

export interface Hit {
  s: Server;
  /** km from the searched place to the listed location */
  d: number;
  /** km to the physical host for virtual servers (equals d otherwise) */
  dp: number;
  match: boolean;
  /** the extra 7th entry: nearest physical server when all six results are virtual */
  extra?: boolean;
}
