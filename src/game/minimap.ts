import { BuildingFootprint, MinimapVehicle } from './types';
import { ShopZoneBounds } from './shops';

export class MinimapRenderer {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly footprints: BuildingFootprint[];
  private readonly shops: ShopZoneBounds[];

  constructor(
    canvas: HTMLCanvasElement,
    footprints: BuildingFootprint[],
    shops: ShopZoneBounds[] = []
  ) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d')!;
    this.footprints = footprints;
    this.shops = shops;
  }

  public render(
    playerX: number,
    playerZ: number,
    playerYaw: number,
    vehicles: MinimapVehicle[]
  ): void {
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;
    const scale = 0.72; // pixels per world meter

    ctx.clearRect(0, 0, w, h);

    // Asphalt dark backdrop
    ctx.fillStyle = '#171d29';
    ctx.fillRect(0, 0, w, h);

    ctx.save();
    ctx.translate(w / 2, h / 2);

    const toScreenX = (wx: number) => (wx - playerX) * scale;
    const toScreenY = (wz: number) => (wz - playerZ) * scale;

    // Aurelia Bay water (Z > 168)
    ctx.fillStyle = '#164b6e';
    ctx.fillRect(-w, toScreenY(168), w * 2, 300);

    // Harborfront Boardwalk & Pier
    ctx.fillStyle = '#6f5540';
    ctx.fillRect(toScreenX(-158), toScreenY(158), 316 * scale, 10 * scale);
    ctx.fillRect(toScreenX(-8), toScreenY(168), 16 * scale, 20 * scale);

    // Central Meridian Park green block
    ctx.fillStyle = '#2d6e46';
    ctx.fillRect(toScreenX(-24), toScreenY(28), 48 * scale, 54 * scale);

    // Park Fountain circle
    ctx.fillStyle = '#53cde3';
    ctx.beginPath();
    ctx.arc(toScreenX(0), toScreenY(55), 4.5 * scale, 0, Math.PI * 2);
    ctx.fill();

    // City building footprints
    for (let i = 0; i < this.footprints.length; i++) {
      const b = this.footprints[i];
      ctx.fillStyle = b.color;
      ctx.fillRect(
        toScreenX(b.minX),
        toScreenY(b.minZ),
        (b.maxX - b.minX) * scale,
        (b.maxZ - b.minZ) * scale
      );
    }

    // Enterable shop spaces & doorway pins
    for (let i = 0; i < this.shops.length; i++) {
      const s = this.shops[i];
      ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
      ctx.fillRect(
        toScreenX(s.minX),
        toScreenY(s.minZ),
        (s.maxX - s.minX) * scale,
        (s.maxZ - s.minZ) * scale
      );
      ctx.strokeStyle = s.mapColor;
      ctx.lineWidth = 1.2;
      ctx.strokeRect(
        toScreenX(s.minX),
        toScreenY(s.minZ),
        (s.maxX - s.minX) * scale,
        (s.maxZ - s.minZ) * scale
      );
      ctx.fillStyle = s.mapColor;
      ctx.beginPath();
      ctx.arc(toScreenX(s.doorX), toScreenY(s.doorZ), 2.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // The Grand Meridian Hotel (highlighted in gold!)
    ctx.fillStyle = '#d4a348';
    ctx.fillRect(toScreenX(-16), toScreenY(-16), 32 * scale, 26 * scale);
    ctx.strokeStyle = '#fff3c9';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(toScreenX(-16), toScreenY(-16), 32 * scale, 26 * scale);

    // Aurelia Police Precinct 1 (navy + light-blue badge)
    ctx.fillStyle = '#1d4ed8';
    ctx.fillRect(toScreenX(-61), toScreenY(102), 18 * scale, 22 * scale);
    ctx.strokeStyle = '#93c5fd';
    ctx.lineWidth = 1.4;
    ctx.strokeRect(toScreenX(-61), toScreenY(102), 18 * scale, 22 * scale);
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 8px -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('PD', toScreenX(-52), toScreenY(113));

    // Moving vehicles & flashing police cruisers
    for (let i = 0; i < vehicles.length; i++) {
      const v = vehicles[i];
      const vx = toScreenX(v.x);
      const vy = toScreenY(v.z);
      if (Math.abs(vx) > w / 2 + 4 || Math.abs(vy) > h / 2 + 4) continue;
      if (v.isPolice) {
        ctx.fillStyle = v.color;
        ctx.fillRect(vx - 3, vy - 3, 6, 6);
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1;
        ctx.strokeRect(vx - 3, vy - 3, 6, 6);
      } else {
        ctx.fillStyle = v.color;
        ctx.fillRect(vx - 1.5, vy - 1.5, 3, 3);
      }
    }

    // Player facing vision cone (matches forward = (-sin(yaw), -cos(yaw)))
    ctx.save();
    ctx.rotate(-playerYaw);
    ctx.fillStyle = 'rgba(240, 194, 107, 0.28)';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, 22, -Math.PI / 2 - 0.45, -Math.PI / 2 + 0.45);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Player directional marker (north-up map: forward = (-sin(yaw), -cos(yaw)))
    const fx = -Math.sin(playerYaw);
    const fz = -Math.cos(playerYaw);
    const rx = Math.cos(playerYaw);
    const rz = -Math.sin(playerYaw);
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#0d111a';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(fx * 7, fz * 7);
    ctx.lineTo(-fx * 4.5 + rx * 4.5, -fz * 4.5 + rz * 4.5);
    ctx.lineTo(-fx * 2.5, -fz * 2.5);
    ctx.lineTo(-fx * 4.5 - rx * 4.5, -fz * 4.5 - rz * 4.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.restore();

    // Compass "N" indicator
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.font = '700 10px -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('N', w / 2, 12);
  }
}
