import { AttributionControl, Map, MercatorCoordinate, supported, type GeoJSONSource } from "mapbox-gl/esm";
import { useEffect, useLayoutEffect, useRef } from "react";
import { type Point } from "./geography";
import { mercatorUnitsPerUnit, schoolLocation, type RoadRoutes } from "./road-routes";
import "mapbox-gl/mapbox-gl.css";


function camera(center: Point, pixelsPerUnit: number) {
  return {
    center: new MercatorCoordinate(
      schoolLocation.x + center.x * mercatorUnitsPerUnit,
      schoolLocation.y + center.y * mercatorUnitsPerUnit,
    ).toLngLat(),
    zoom: Math.log2(pixelsPerUnit / (512 * mercatorUnitsPerUnit)),
  };
}

export function MapboxBasemap({ routes, routeIds, focused, dark, center, scale, width, height, ready, onReady, onFailure }: {
  routes: RoadRoutes;
  routeIds: string;
  focused?: string;
  dark: boolean;
  center: Point;
  scale: number;
  width: number;
  height: number;
  ready: boolean;
  onReady: (ready: boolean) => void;
  onFailure: (failed: boolean) => void;
}) {
  const container = useRef<HTMLDivElement>(null);
  const mapRef = useRef<Map>(null);
  const sourceRoutes = useRef<{ source: GeoJSONSource; routes: RoadRoutes }>(null);
  const style = dark ? "mapbox://styles/mapbox/dark-v11" : "mapbox://styles/mapbox/light-v11";
  const currentStyle = useRef(style);
  const initialCamera = useRef(camera(center, scale));

  useEffect(() => {
    const accessToken = process.env.NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN;
    if (!accessToken || !container.current) return;

    if (!supported()) {
      onFailure(true);
      return;
    }

    try {
      const map = new Map({
        ...initialCamera.current,
        container: container.current,
        accessToken,
        style: currentStyle.current,
        projection: "mercator",
        interactive: false,
        trackResize: false,
        attributionControl: false,
      });
      mapRef.current = map;
      map.addControl(new AttributionControl({ compact: false }));
      const timeout = setTimeout(() => onFailure(true), 15_000);
      function showMap() {
        clearTimeout(timeout);
        onFailure(false);
        onReady(true);
      }
      map.once("load", showMap);
      map.on("webglcontextlost", () => {
        onReady(false);
        onFailure(true);
      });
      map.on("webglcontextrestored", () => map.once("idle", showMap));
      return () => {
        clearTimeout(timeout);
        mapRef.current = null;
        map.remove();
      };
    } catch {
      container.current.replaceChildren();
      onFailure(true);
    }
  }, [onReady, onFailure]);

  useEffect(() => {
    if (currentStyle.current !== style) {
      currentStyle.current = style;
      mapRef.current?.setStyle(style);
    }
  }, [style]);

  // Render the exact Directions geometry in the same projection and frame as
  // the road tiles. The moving markers use these same coordinates.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    function draw() {
      if (!map) return;
      let source = map.getSource<GeoJSONSource>("school-routes");
      if (!source) {
        map.addSource("school-routes", {
          type: "geojson",
          tolerance: 0,
          data: { type: "FeatureCollection", features: [] },
        });
        source = map.getSource<GeoJSONSource>("school-routes");
        for (const id of ["route-outline", "route-line"]) {
          map.addLayer({
            id, type: "line", source: "school-routes",
            layout: { "line-cap": "round", "line-join": "round" },
          });
        }
      }
      if (source && (sourceRoutes.current?.source !== source || sourceRoutes.current.routes !== routes)) {
        source.setData({
          type: "FeatureCollection",
          features: Object.entries(routes).flatMap(([id, route]) => route ? [{
            type: "Feature" as const,
            properties: { id },
            geometry: {
              type: "LineString" as const,
              coordinates: route.coordinates ?? route.points.map(point => camera(point, 1).center.toArray()),
            },
          }] : []),
        });
        sourceRoutes.current = { source, routes };
      }
      const ids = routeIds ? routeIds.split(",") : [];
      for (const id of ["route-outline", "route-line"]) {
        map.setFilter(id, ["in", ["get", "id"], ["literal", ids]]);
      }
      map.setPaintProperty("route-outline", "line-color", dark ? "#151719" : "#ffffff");
      map.setPaintProperty("route-outline", "line-width", focused ? 9 : 5);
      map.setPaintProperty("route-outline", "line-opacity", .72);
      map.setPaintProperty("route-line", "line-color", dark ? "#f2fca9" : "#08745e");
      map.setPaintProperty("route-line", "line-width", focused ? 5 : 2.8);
      map.setPaintProperty("route-line", "line-opacity", focused ? 1 : .85);
    }
    if (map.getLayer("route-line") || map.isStyleLoaded()) draw();
    else map.once("idle", draw);
    map.on("style.load", draw);
    return () => {
      map.off("idle", draw);
      map.off("style.load", draw);
    };
  }, [routes, routeIds, focused, dark, ready]);

  useLayoutEffect(() => {
    mapRef.current?.resize();
  }, [width, height]);

  useLayoutEffect(() => {
    mapRef.current?.jumpTo(camera(center, scale));
  }, [center, scale]);

  return <div className="fleet-mapbox" ref={container} data-ready={ready} inert={!ready} />;
}
