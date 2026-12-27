import { useState } from 'react';
import { CloudRain, Droplets, LocateFixed, Thermometer, Wind } from 'lucide-react';
import type { WeatherData } from '../types';
import type { TranslationKey } from '../data/translations';
import { ETHIOPIA_REGIONS } from '../data/catalog';

interface WeatherViewProps {
  weather: WeatherData | null;
  loading: boolean;
  error: string | null;
  selectedRegion: { name: string; lat: number; lon: number };
  onSelectRegion: (region: { name: string; lat: number; lon: number }) => void;
  t: (key: TranslationKey) => string;
}

function describeWeatherCode(code: number): string {
  if (code === 0) return 'Clear sky';
  if (code <= 3) return 'Partly cloudy';
  if (code <= 48) return 'Foggy / Misty';
  if (code <= 57) return 'Light drizzle';
  if (code <= 67) return 'Rain';
  if (code <= 77) return 'Showers / Sleet';
  if (code <= 82) return 'Heavy rain showers';
  if (code >= 95) return 'Thunderstorm';
  return 'Variable clouds';
}

export function WeatherView({
  weather,
  loading,
  error,
  selectedRegion,
  onSelectRegion,
  t,
}: WeatherViewProps) {
  const [geoStatus, setGeoStatus] = useState<string | null>(null);

  const handleGeolocate = () => {
    if (!navigator.geolocation) {
      setGeoStatus('Location services are unavailable in this browser.');
      return;
    }
    setGeoStatus('Detecting your location...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGeoStatus(null);
        onSelectRegion({
          name: `My Location (${pos.coords.latitude.toFixed(2)}, ${pos.coords.longitude.toFixed(2)})`,
          lat: pos.coords.latitude,
          lon: pos.coords.longitude,
        });
      },
      () => {
        setGeoStatus('Location permission denied. Choose a region from the list below.');
      },
      { timeout: 8000 }
    );
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#143628] dark:text-[#ECF2EE]">
            {t('weatherTitle')}
          </h1>
          <p className="mt-1.5 text-sm sm:text-base text-[#4F6258] dark:text-[#A3B4AA]">
            {t('weatherSubtitle')}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={
              ETHIOPIA_REGIONS.find(
                (r) => Math.abs(r.lat - selectedRegion.lat) < 0.01 && Math.abs(r.lon - selectedRegion.lon) < 0.01
              )?.id || 'custom'
            }
            onChange={(e) => {
              const found = ETHIOPIA_REGIONS.find((r) => r.id === e.target.value);
              if (found) onSelectRegion({ name: found.name, lat: found.lat, lon: found.lon });
            }}
            className="px-3.5 py-2.5 text-sm rounded-lg border border-[#CFD8D1] dark:border-[#24372D] bg-white dark:bg-[#111B16] text-[#14201A] dark:text-[#ECF2EE]"
          >
            {ETHIOPIA_REGIONS.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
            <option value="custom">{selectedRegion.name}</option>
          </select>

          <button
            type="button"
            onClick={handleGeolocate}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-lg bg-[#143628] text-white hover:bg-[#1B4A36] dark:bg-[#2E7D4F] cursor-pointer whitespace-nowrap"
          >
            <LocateFixed className="w-4 h-4" />
            {t('useMyLocation')}
          </button>
        </div>
      </div>

      {geoStatus && (
        <p className="text-xs text-[#54675D] dark:text-[#9EB0A6]">{geoStatus}</p>
      )}

      {loading && (
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((n) => (
            <div
              key={n}
              className="h-28 rounded-xl border border-[#DCE3DD] dark:border-[#213229] bg-white dark:bg-[#111B16] animate-pulse"
            />
          ))}
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-[#E5B9B3] dark:border-[#5C312C] bg-[#FDF2F1] dark:bg-[#261614] p-4 text-sm text-[#8F2D22] dark:text-[#F4A59B]">
          {error}
        </div>
      )}

      {weather?.current && !loading && (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="p-5 rounded-xl border border-[#DCE3DD] dark:border-[#213229] bg-white dark:bg-[#111B16]">
              <div className="flex items-center gap-2 text-xs text-[#5B6F64] dark:text-[#96ABA0]">
                <Thermometer className="w-4 h-4" />
                Temperature
              </div>
              <div className="mt-2 font-display text-3xl font-semibold tabular-nums text-[#143628] dark:text-[#ECF2EE]">
                {weather.current.temperature_2m.toFixed(1)}°C
              </div>
              <div className="text-xs text-[#54675D] dark:text-[#9EB0A6] mt-1">
                {describeWeatherCode(weather.current.weather_code)}
              </div>
            </div>

            <div className="p-5 rounded-xl border border-[#DCE3DD] dark:border-[#213229] bg-white dark:bg-[#111B16]">
              <div className="flex items-center gap-2 text-xs text-[#5B6F64] dark:text-[#96ABA0]">
                <Droplets className="w-4 h-4" />
                Humidity
              </div>
              <div className="mt-2 font-display text-3xl font-semibold tabular-nums text-[#143628] dark:text-[#ECF2EE]">
                {weather.current.relative_humidity_2m}%
              </div>
              <div className="text-xs text-[#54675D] dark:text-[#9EB0A6] mt-1">
                Relative air moisture
              </div>
            </div>

            <div className="p-5 rounded-xl border border-[#DCE3DD] dark:border-[#213229] bg-white dark:bg-[#111B16]">
              <div className="flex items-center gap-2 text-xs text-[#5B6F64] dark:text-[#96ABA0]">
                <CloudRain className="w-4 h-4" />
                Rainfall
              </div>
              <div className="mt-2 font-display text-3xl font-semibold tabular-nums text-[#143628] dark:text-[#ECF2EE]">
                {weather.current.precipitation.toFixed(1)} mm
              </div>
              <div className="text-xs text-[#54675D] dark:text-[#9EB0A6] mt-1">
                Current observation
              </div>
            </div>

            <div className="p-5 rounded-xl border border-[#DCE3DD] dark:border-[#213229] bg-white dark:bg-[#111B16]">
              <div className="flex items-center gap-2 text-xs text-[#5B6F64] dark:text-[#96ABA0]">
                <Wind className="w-4 h-4" />
                Wind Speed
              </div>
              <div className="mt-2 font-display text-3xl font-semibold tabular-nums text-[#143628] dark:text-[#ECF2EE]">
                {weather.current.wind_speed_10m.toFixed(1)} km/h
              </div>
              <div className="text-xs text-[#54675D] dark:text-[#9EB0A6] mt-1">
                10 m surface wind
              </div>
            </div>
          </div>

          {/* Risk Advisories */}
          <section className="space-y-4">
            <h2 className="font-display text-2xl font-semibold text-[#143628] dark:text-[#ECF2EE]">
              Environmental Crop Disease Risk Watch
            </h2>
            <div className="grid md:grid-cols-2 gap-4">
              {weather.riskNotes.map((note, idx) => (
                <div
                  key={idx}
                  className="p-5 rounded-xl border border-[#DCE3DD] dark:border-[#213229] bg-white dark:bg-[#111B16] space-y-1.5"
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <h3 className="text-base font-semibold text-[#143628] dark:text-[#ECF2EE]">
                      {note.title}
                    </h3>
                    <span
                      className={`text-xs font-semibold capitalize ${
                        note.level === 'high'
                          ? 'text-[#9B2C20] dark:text-[#F09A90]'
                          : note.level === 'moderate'
                          ? 'text-[#8C640A] dark:text-[#E5B942]'
                          : 'text-[#2E7D4F] dark:text-[#7CD09E]'
                      }`}
                    >
                      {note.level} risk
                    </span>
                  </div>
                  <p className="text-sm text-[#4F6258] dark:text-[#A3B4AA] leading-relaxed">
                    {note.detail}
                  </p>
                </div>
              ))}
            </div>
            <p className="text-xs text-[#5B6F64] dark:text-[#96ABA0]">{t('weatherDisclaimer')}</p>
          </section>

          {/* 7-Day Forecast Table */}
          {weather.daily && (
            <section className="space-y-3">
              <h2 className="font-display text-2xl font-semibold text-[#143628] dark:text-[#ECF2EE]">
                7-Day Forecast
              </h2>
              <div className="overflow-x-auto rounded-xl border border-[#DCE3DD] dark:border-[#213229] bg-white dark:bg-[#111B16]">
                <table className="w-full text-sm">
                  <thead className="border-b border-[#DCE3DD] dark:border-[#1E2E26] text-xs text-[#5B6F64] dark:text-[#96ABA0]">
                    <tr>
                      <th className="text-left px-4 py-3 font-semibold">Date</th>
                      <th className="text-left px-4 py-3 font-semibold">Condition</th>
                      <th className="text-right px-4 py-3 font-semibold">Low / High</th>
                      <th className="text-right px-4 py-3 font-semibold">Rain (mm)</th>
                      <th className="text-right px-4 py-3 font-semibold">Rain Prob.</th>
                      <th className="text-right px-4 py-3 font-semibold">Max Wind</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E7ECE8] dark:divide-[#1C2A23]">
                    {weather.daily.time.map((day, idx) => (
                      <tr key={day} className="hover:bg-[#F5F8F5] dark:hover:bg-[#15221B]">
                        <td className="px-4 py-3 font-medium text-[#143628] dark:text-[#ECF2EE] whitespace-nowrap">
                          {new Date(`${day}T12:00:00`).toLocaleDateString(undefined, {
                            weekday: 'short',
                            month: 'short',
                            day: 'numeric',
                          })}
                        </td>
                        <td className="px-4 py-3 text-[#4F6258] dark:text-[#A3B4AA] whitespace-nowrap">
                          {describeWeatherCode(weather.daily!.weather_code[idx])}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums text-[#14201A] dark:text-[#DCE6DF] whitespace-nowrap">
                          {weather.daily!.temperature_2m_min[idx].toFixed(0)}° /{' '}
                          {weather.daily!.temperature_2m_max[idx].toFixed(0)}°C
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums text-[#14201A] dark:text-[#DCE6DF]">
                          {(weather.daily!.precipitation_sum[idx] || 0).toFixed(1)}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums text-[#14201A] dark:text-[#DCE6DF]">
                          {weather.daily!.precipitation_probability_max[idx] ?? 0}%
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums text-[#14201A] dark:text-[#DCE6DF] whitespace-nowrap">
                          {(weather.daily!.wind_speed_10m_max[idx] || 0).toFixed(0)} km/h
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="text-xs text-[#64786D] dark:text-[#8FA398]">
                Data source: {weather.source} ({weather.timezone})
              </p>
            </section>
          )}
        </>
      )}
    </div>
  );
}
