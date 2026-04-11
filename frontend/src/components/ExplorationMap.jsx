import { useEffect, useMemo } from 'react';
import { MapContainer, TileLayer, Marker, Popup, useMap, Polyline } from 'react-leaflet';
import L from 'leaflet';
import { Box, CircularProgress } from '@mui/material';

function bubbleColor(valueScore) {
  const s = Number(valueScore) || 50;
  const hue = (Math.max(0, Math.min(100, s)) / 100) * 128;
  return `hsl(${hue}, 78%, 32%)`;
}

function AutoBounds({ mapData }) {
  const map = useMap();
  useEffect(() => {
    if (!mapData?.length) {
      map.setView([35.8617, 104.1954], 4);
      return;
    }
    if (mapData.length === 1) {
      map.setView([mapData[0].lat, mapData[0].lng], 5);
      return;
    }
    const b = L.latLngBounds(mapData.map((m) => [m.lat, m.lng]));
    map.fitBounds(b, { padding: [56, 56], maxZoom: 6 });
  }, [map, mapData]);
  return null;
}

/** Leaflet Popup 内用原生 HTML，避免 MUI 在 Portal 中与主题上下文冲突导致整页崩溃 */
function PricePopupContent({ item, idx, variant, onOpenFlight }) {
  if (variant === 'route') {
    return (
      <div style={{ minWidth: 180, fontFamily: 'system-ui, sans-serif' }}>
        <div style={{ fontWeight: 700, fontSize: 15 }}>{item.routeLabel || item.city}</div>
        <div style={{ fontSize: 12, color: '#666', marginTop: 4 }}>路线节点 {idx + 1}</div>
      </div>
    );
  }
  return (
    <div style={{ minWidth: 200, fontFamily: 'system-ui, sans-serif' }}>
      <div style={{ fontWeight: 700, fontSize: 16 }}>{item.city}</div>
      <div style={{ fontSize: 18, fontWeight: 800, color: '#0d47a1', margin: '6px 0' }}>全包约 ¥{Math.round(item.price)}</div>
      <div style={{ fontSize: 12, color: '#555', marginBottom: 8 }}>性价比 {item.value_score ?? '—'}/100</div>
      {item.airline ? <div style={{ fontSize: 11, color: '#777' }}>{item.airline} · 含税示意</div> : null}
      {item.flight_id ? (
        <button
          type="button"
          style={{
            marginTop: 10,
            width: '100%',
            padding: '8px 12px',
            borderRadius: 8,
            border: 'none',
            background: '#0d47a1',
            color: '#fff',
            fontWeight: 600,
            cursor: 'pointer',
          }}
          onClick={() => onOpenFlight(item.flight_id)}
        >
          查看精简航班卡片
        </button>
      ) : null}
    </div>
  );
}

export default function ExplorationMap({ mapData, loading, onOpenFlight, variant = 'prices', height = 640 }) {
  const safePoints = useMemo(
    () =>
      (mapData || []).filter((m) => {
        const lat = Number(m.lat);
        const lng = Number(m.lng);
        return Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;
      }),
    [mapData],
  );

  const markers = useMemo(() => {
    return safePoints.map((item, idx) => {
      const lat = Number(item.lat);
      const lng = Number(item.lng);
      if (variant === 'route') {
        const label = item.city || `点${idx + 1}`;
        return {
          ...item,
          lat,
          lng,
          icon: L.divIcon({
            className: 'price-bubble-icon',
            html: `<div class="price-bubble-inner" style="background:#0d47a1;width:28px;height:28px;border-radius:50%;line-height:24px;padding:0;font-size:13px">${idx + 1}</div>`,
            iconSize: [32, 32],
            iconAnchor: [16, 16],
          }),
          routeLabel: label,
        };
      }
      return {
        ...item,
        lat,
        lng,
        icon: L.divIcon({
          className: 'price-bubble-icon',
          html: `<div class="price-bubble-inner" style="background:${bubbleColor(item.value_score)}">¥${Math.round(item.price)}</div>`,
          iconSize: [76, 36],
          iconAnchor: [38, 18],
        }),
      };
    });
  }, [safePoints, variant]);

  const routeLine = useMemo(() => {
    if (!safePoints?.length || safePoints.length < 2) return null;
    return safePoints.map((m) => [Number(m.lat), Number(m.lng)]);
  }, [safePoints]);

  return (
    <Box
      sx={{
        position: 'relative',
        height,
        width: '100%',
        borderRadius: 2,
        overflow: 'hidden',
        border: '1px solid',
        borderColor: 'divider',
      }}
    >
      {loading ? (
        <Box sx={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 2, bgcolor: 'rgba(255,255,255,0.7)' }}>
          <CircularProgress />
        </Box>
      ) : null}
      <MapContainer center={[35.8617, 104.1954]} zoom={4} style={{ height: '100%', width: '100%' }} scrollWheelZoom>
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OSM</a> &copy; <a href="https://carto.com/">CARTO</a>'
          url="https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png"
          subdomains="abcd"
          maxZoom={19}
        />
        <AutoBounds mapData={safePoints} />
        {routeLine ? <Polyline positions={routeLine} pathOptions={{ color: '#1976d2', weight: 2, dashArray: '6 8', opacity: 0.55 }} /> : null}
        {markers.map((item, idx) => (
          <Marker key={`${item.city}-${idx}`} position={[item.lat, item.lng]} icon={item.icon}>
            <Popup>
              <PricePopupContent item={item} idx={idx} variant={variant} onOpenFlight={onOpenFlight} />
            </Popup>
          </Marker>
        ))}
      </MapContainer>
    </Box>
  );
}
