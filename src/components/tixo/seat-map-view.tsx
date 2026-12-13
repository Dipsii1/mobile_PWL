import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import Svg, { Ellipse, G, Path, Rect, Text as SvgText } from 'react-native-svg';

import { T } from '@/constants/tixo';
import type { SeatMap, SeatMapSeat, SeatStatus } from '@/types/event.types';

// Geometri disamakan dengan SeatMapViewer di web (Frontend_tiketkonser/src/lib/seatMap.ts).
const curveThickness = (w: number, h: number) => Math.min(w, h) * 0.45;

function curvePath(w: number, h: number) {
  const t = curveThickness(w, h);
  const rx = Math.max(w - t, 1);
  const ry = Math.max(h / 2 - t, 1);
  return `M${w} 0A${w} ${h / 2} 0 0 0 ${w} ${h}L${w} ${h - t}A${rx} ${ry} 0 0 1 ${w} ${t}Z`;
}

// Label tetap terbaca saat elemen diputar terbalik.
function labelFlip(rotation: number) {
  const r = ((rotation % 360) + 360) % 360;
  return r > 90 && r <= 270 ? 180 : 0;
}

function readableText(color: string) {
  if (!/^#[0-9a-f]{6}$/i.test(color)) return T.fg;
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16) / 255);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.55 ? T.onAccent : T.fg;
}

const STATUS: Record<SeatStatus, { label: string; fill: string }> = {
  available: { label: 'Tersedia', fill: T.accent },
  held: { label: 'Ditahan', fill: T.muted },
  sold: { label: 'Terjual', fill: '#52525B' },
  blocked: { label: 'Tidak dijual', fill: '#52525B' },
};

const LEGEND: SeatStatus[] = ['available', 'held', 'sold'];
const PAD = 40;
const SELECTED_FILL = T.fg;
// Ukuran kursi minimum di layar saat bisa dipilih, agar tetap bisa diketuk.
const MIN_SEAT_PX = 26;

type Box = { x: number; y: number; width: number; height: number; rotation?: number | null };

// Kotak tampilan dipotong ke isi denah agar tidak banyak ruang kosong di layar HP.
function contentBox(map: SeatMap) {
  const items: Box[] = [...map.sections, ...map.seats, ...(map.shapes ?? [])];
  if (!items.length) return { x: 0, y: 0, width: map.width, height: map.height };
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const { x, y, width, height, rotation } of items) {
    // Elemen yang diputar bukan kelipatan 180° bisa keluar kotaknya; pakai sisi terpanjang.
    const r = (((rotation ?? 0) % 180) + 180) % 180;
    const half = r ? Math.max(width, height) / 2 : 0;
    const cx = x + width / 2;
    const cy = y + height / 2;
    x0 = Math.min(x0, half ? cx - half : x);
    y0 = Math.min(y0, (half ? cy - half : y) - 30); // ruang label area di atas
    x1 = Math.max(x1, half ? cx + half : x + width);
    y1 = Math.max(y1, (half ? cy + half : y + height) + 30);
  }
  return { x: x0 - PAD, y: y0 - PAD, width: x1 - x0 + PAD * 2, height: y1 - y0 + PAD * 2 };
}

type Props = {
  map: SeatMap;
  /** Diisi untuk mode pilih kursi. */
  selected?: string[];
  onToggleSeat?: (seat: SeatMapSeat) => void;
};

export function SeatMapView({ map, selected = [], onToggleSeat }: Props) {
  const [frameWidth, setFrameWidth] = useState(0);
  const available = map.seats.filter((seat) => seat.status === 'available').length;
  const box = contentBox(map);
  const ratio = Math.max(box.width / box.height, 0.6);

  // Mode pilih: denah diperbesar sampai kursi terkecil >= MIN_SEAT_PX, digeser ke samping.
  const minSeat = Math.min(...map.seats.map((seat) => Math.min(seat.width, seat.height)), Infinity);
  const zoomWidth = onToggleSeat && Number.isFinite(minSeat) ? Math.min(box.width * (MIN_SEAT_PX / minSeat), 2400) : 0;
  const svgWidth = Math.max(frameWidth, zoomWidth);

  const svg = (
    <Svg
      width={onToggleSeat ? svgWidth : '100%'}
      height={onToggleSeat ? svgWidth / ratio : '100%'}
      viewBox={`${box.x} ${box.y} ${box.width} ${box.height}`}>
          {(map.shapes ?? []).map((shape) => {
            const cx = shape.x + shape.width / 2;
            const cy = shape.y + shape.height / 2;
            const rotation = shape.rotation ?? 0;
            const fill = shape.color || T.line;
            const isText = shape.type === 'text';
            const labelX = shape.type === 'curve' ? shape.x + curveThickness(shape.width, shape.height) / 2 : cx;
            return (
              <G key={shape.id} rotation={rotation} origin={`${cx}, ${cy}`}>
                {shape.type === 'curve' ? (
                  <Path d={curvePath(shape.width, shape.height)} x={shape.x} y={shape.y} fill={fill} />
                ) : shape.type === 'circle' ? (
                  <Ellipse cx={cx} cy={cy} rx={shape.width / 2} ry={shape.height / 2} fill={fill} />
                ) : (
                  !isText && (
                    <Rect
                      x={shape.x}
                      y={shape.y}
                      width={shape.width}
                      height={shape.height}
                      rx={shape.type === 'stage' ? 4 : 10}
                      fill={fill}
                      stroke={T.line}
                      strokeWidth={2}
                    />
                  )
                )}
                {!!shape.label && (
                  <SvgText
                    x={labelX}
                    y={cy}
                    rotation={labelFlip(rotation)}
                    origin={`${labelX}, ${cy}`}
                    textAnchor="middle"
                    alignmentBaseline="central"
                    fontWeight="bold"
                    fontSize={shape.type === 'stage' ? 26 : 16}
                    fill={isText ? fill : readableText(fill)}>
                    {shape.label}
                  </SvgText>
                )}
              </G>
            );
          })}

          {map.sections.map((section) => {
            const shape = section.shape ?? 'rect';
            const props = { fill: T.bg, stroke: T.line, strokeWidth: 2 };
            const flip = labelFlip(section.rotation ?? 0);
            const labelX = section.x + 14;
            const labelY = shape === 'rect' ? section.y + 24 : section.y - 10;
            return (
              <G
                key={section.id}
                rotation={section.rotation ?? 0}
                origin={`${section.x + section.width / 2}, ${section.y + section.height / 2}`}>
                {shape === 'circle' ? (
                  <Ellipse
                    cx={section.x + section.width / 2}
                    cy={section.y + section.height / 2}
                    rx={section.width / 2}
                    ry={section.height / 2}
                    {...props}
                  />
                ) : shape === 'curve' || shape === 'curve-flip' ? (
                  <Path
                    d={curvePath(section.width, section.height)}
                    transform={
                      shape === 'curve'
                        ? `translate(${section.x} ${section.y})`
                        : `translate(${section.x + section.width} ${section.y}) scale(-1 1)`
                    }
                    {...props}
                  />
                ) : (
                  <Rect x={section.x} y={section.y} width={section.width} height={section.height} rx={10} {...props} />
                )}
                <SvgText
                  x={labelX}
                  y={labelY}
                  rotation={flip}
                  origin={`${labelX}, ${labelY}`}
                  textAnchor={flip ? 'end' : 'start'}
                  fontSize={18}
                  fontWeight="600"
                  fill={T.muted}>
                  {section.label}
                </SvgText>
              </G>
            );
          })}

          {map.seats.map((seat) => {
            const isSelected = selected.includes(seat.id);
            const fill = isSelected ? SELECTED_FILL : (STATUS[seat.status]?.fill ?? STATUS.blocked.fill);
            const onPress = onToggleSeat && (seat.status === 'available' || isSelected) ? () => onToggleSeat(seat) : undefined;
            return (
              <G key={seat.id} onPress={onPress}>
                <Rect x={seat.x} y={seat.y} width={seat.width} height={seat.height} rx={6} fill={fill} />
                {/* Nomor kursi dikecilkan mengikuti ukuran kursi; tidak menangkap ketukan agar Rect tetap bisa ditekan. */}
                <SvgText
                  x={seat.x + seat.width / 2}
                  y={seat.y + seat.height / 2}
                  textAnchor="middle"
                  alignmentBaseline="central"
                  fontSize={Math.min(seat.width, seat.height) * (seat.label.length > 3 ? 0.3 : 0.38)}
                  fontWeight="bold"
                  fill={fill === T.accent ? T.onAccent : readableText(fill)}
                  pointerEvents="none">
                  {seat.label}
                </SvgText>
              </G>
            );
          })}
    </Svg>
  );

  return (
    <View className="gap-3">
      <View
        accessible={!onToggleSeat}
        accessibilityRole="image"
        accessibilityLabel={`Denah venue: ${map.seats.length} kursi, ${available} tersedia.`}
        onLayout={(e) => setFrameWidth(e.nativeEvent.layout.width)}
        className="overflow-hidden rounded-2xl border border-line bg-card"
        style={onToggleSeat ? undefined : { aspectRatio: ratio }}>
        {onToggleSeat ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={svgWidth > frameWidth}>
            {frameWidth > 0 && svg}
          </ScrollView>
        ) : (
          svg
        )}
      </View>

      {map.seats.length > 0 && (
        <View className="flex-row flex-wrap gap-x-4 gap-y-2">
          {LEGEND.map((status) => (
            <View key={status} className="flex-row items-center gap-1.5">
              <View className="h-3 w-3 rounded-[3px]" style={{ backgroundColor: STATUS[status].fill }} />
              <Text className="text-xs text-muted">{STATUS[status].label}</Text>
            </View>
          ))}
          {onToggleSeat && (
            <View className="flex-row items-center gap-1.5">
              <View className="h-3 w-3 rounded-[3px]" style={{ backgroundColor: SELECTED_FILL }} />
              <Text className="text-xs text-muted">Dipilih</Text>
            </View>
          )}
          <Text className="text-xs font-semibold text-fg">{available} kursi tersedia</Text>
        </View>
      )}
    </View>
  );
}
