import React, { useEffect, useState } from 'react';
import {
  AdvancedMarker,
  APIProvider,
  Map as GoogleMap,
  Pin,
  useApiLoadingStatus,
  APILoadingStatus,
} from '@vis.gl/react-google-maps';
import { Crosshair, MapPin } from 'lucide-react';
import { LAHORE_AREAS, LAHORE_CENTER, type JobPosting } from '../types/kaampay';

const GOOGLE_MAPS_API_KEY = import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined;

interface PickerProps {
  mode: 'picker';
  lat: number;
  lng: number;
  areaName: string;
  onSelectLocation: (lat: number, lng: number, areaName?: string) => void;
  heightClass?: string;
}

interface DiscoveryMapProps {
  mode: 'discovery';
  jobs: JobPosting[];
  centerLat: number;
  centerLng: number;
  selectedJobId?: string | null;
  onSelectJob: (job: JobPosting) => void;
  heightClass?: string;
}

type LahoreMapProps = PickerProps | DiscoveryMapProps;

function MapInner(props: LahoreMapProps) {
  const status = useApiLoadingStatus();
  const [mapFailed, setMapFailed] = useState(false);

  useEffect(() => {
    if (status === APILoadingStatus.FAILED || status === APILoadingStatus.AUTH_FAILURE) {
      setMapFailed(true);
    }
    const onQuota = () => setMapFailed(true);
    window.addEventListener('gmp-quota-exceeded', onQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuota);
  }, [status]);

  if (mapFailed) {
    return <FallbackLahoreMap {...props} />;
  }

  const center =
    props.mode === 'picker'
      ? { lat: props.lat || LAHORE_CENTER.lat, lng: props.lng || LAHORE_CENTER.lng }
      : { lat: props.centerLat || LAHORE_CENTER.lat, lng: props.centerLng || LAHORE_CENTER.lng };

  return (
    <div className={`w-full rounded-xl overflow-hidden border border-slate-200 bg-slate-100 ${props.heightClass || 'h-64'}`}>
      <GoogleMap
        defaultCenter={center}
        center={props.mode === 'picker' ? center : undefined}
        defaultZoom={props.mode === 'picker' ? 13 : 12}
        mapId="DEMO_MAP_ID"
        gestureHandling="greedy"
        disableDefaultUI={false}
        internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
        style={{ width: '100%', height: '100%' }}
        onClick={(ev) => {
          if (props.mode === 'picker' && ev.detail.latLng) {
            props.onSelectLocation(
              Math.round(ev.detail.latLng.lat * 100000) / 100000,
              Math.round(ev.detail.latLng.lng * 100000) / 100000
            );
          }
        }}
      >
        {props.mode === 'picker' ? (
          <AdvancedMarker position={center} title={props.areaName || 'Selected Job Location'}>
            <Pin background="#059669" borderColor="#065f46" glyphColor="#ffffff" />
          </AdvancedMarker>
        ) : (
          props.jobs.map((job) => {
            const isSelected = props.selectedJobId === job.id;
            return (
              <AdvancedMarker
                key={job.id}
                position={{ lat: job.lat, lng: job.lng }}
                title={`${job.title} — ${job.area}`}
                onClick={() => props.onSelectJob(job)}
              >
                <Pin
                  background={isSelected ? '#0f172a' : '#059669'}
                  borderColor={isSelected ? '#0f172a' : '#065f46'}
                  glyphColor="#ffffff"
                  scale={isSelected ? 1.25 : 1}
                />
              </AdvancedMarker>
            );
          })
        )}
      </GoogleMap>
    </div>
  );
}

function FallbackLahoreMap(props: LahoreMapProps) {
  if (props.mode === 'picker') {
    return (
      <div className="w-full rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-700">
            <MapPin className="w-4 h-4 text-emerald-600" />
            <span>Lahore Neighborhood Pin</span>
          </div>
          <span className="font-mono-num text-xs text-slate-500">
            {props.lat.toFixed(4)}, {props.lng.toFixed(4)}
          </span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {LAHORE_AREAS.slice(0, 8).map((area) => {
            const active = props.areaName === area.name;
            return (
              <button
                key={area.name}
                type="button"
                onClick={() => props.onSelectLocation(area.lat, area.lng, area.name)}
                className={`px-2.5 py-2 text-xs rounded-lg border text-left transition-colors truncate cursor-pointer ${
                  active
                    ? 'bg-emerald-600 text-white border-emerald-600 font-medium'
                    : 'bg-white text-slate-700 border-slate-200 hover:border-emerald-300'
                }`}
              >
                {area.name}
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div className="w-full rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2">
      <div className="flex items-center justify-between text-xs text-slate-600 mb-2">
        <span className="font-medium">Lahore Job Locations ({props.jobs.length})</span>
        <span className="font-mono-num">Lahore, PK</span>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-60 overflow-y-auto">
        {props.jobs.map((job) => (
          <button
            key={job.id}
            type="button"
            onClick={() => props.onSelectJob(job)}
            className="flex items-center justify-between p-3 bg-white border border-slate-200 rounded-lg hover:border-emerald-400 text-left cursor-pointer"
          >
            <div className="min-w-0 pr-2">
              <div className="text-sm font-medium text-slate-900 truncate">{job.title}</div>
              <div className="text-xs text-slate-500 truncate">{job.area} · {job.categoryName}</div>
            </div>
            <span className="font-mono-num text-xs text-emerald-700 shrink-0">{job.quotationCount} quotes</span>
          </button>
        ))}
      </div>
    </div>
  );
}

export function LahoreMapPicker(props: LahoreMapProps) {
  const [locating, setLocating] = useState(false);

  const handleUseMyLocation = () => {
    if (props.mode !== 'picker' || !navigator.geolocation) return;
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        props.onSelectLocation(
          Math.round(pos.coords.latitude * 100000) / 100000,
          Math.round(pos.coords.longitude * 100000) / 100000
        );
      },
      () => {
        setLocating(false);
      },
      { timeout: 6000 }
    );
  };

  return (
    <div className="space-y-2.5">
      {props.mode === 'picker' && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <select
              value={props.areaName}
              onChange={(e) => {
                const area = LAHORE_AREAS.find((a) => a.name === e.target.value);
                if (area) {
                  props.onSelectLocation(area.lat, area.lng, area.name);
                }
              }}
              aria-label="Select Lahore neighborhood"
              className="px-3 py-2 bg-white border border-slate-200 rounded-lg text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500"
            >
              {LAHORE_AREAS.map((a) => (
                <option key={a.name} value={a.name}>
                  {a.name}, Lahore
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={handleUseMyLocation}
              disabled={locating}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
            >
              <Crosshair className="w-3.5 h-3.5 text-emerald-600" />
              {locating ? 'Locating...' : 'Use GPS'}
            </button>
          </div>
          <span className="font-mono-num text-xs text-slate-500">
            Pin: {props.lat.toFixed(4)}, {props.lng.toFixed(4)}
          </span>
        </div>
      )}

      {GOOGLE_MAPS_API_KEY ? (
        <APIProvider apiKey={GOOGLE_MAPS_API_KEY} language="en" region="PK" libraries={['marker']}>
          <MapInner {...props} />
        </APIProvider>
      ) : (
        <FallbackLahoreMap {...props} />
      )}

      {props.mode === 'picker' && (
        <p className="text-xs text-slate-500">
          Click anywhere on the Lahore map to adjust the exact pin location, or choose a neighborhood above.
        </p>
      )}
      {props.mode === 'discovery' && props.selectedJobId && (
        <div className="text-xs text-slate-600">
          {(() => {
            const j = props.jobs.find((item) => item.id === props.selectedJobId);
            if (!j) return null;
            return (
              <div className="flex items-center justify-between p-3 bg-white border border-slate-200 rounded-xl">
                <div className="min-w-0 pr-3">
                  <div className="font-semibold text-slate-900 truncate">{j.title}</div>
                  <div className="text-slate-500 truncate">{j.categoryName} · {j.area} · {j.timing}</div>
                </div>
                <span className="font-mono-num text-xs font-medium text-emerald-700 shrink-0">
                  {Math.max(0, j.workersNeeded - j.hiredCount)} open · {j.quotationCount} quotes
                </span>
              </div>
            );
          })()}
        </div>
      )}
    </div>
  );
}
