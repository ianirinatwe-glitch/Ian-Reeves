/** STL (millimetres), OBJ and glTF (metres) export of the external airframe. */
import * as THREE from "three";
import { STLExporter } from "three/examples/jsm/exporters/STLExporter.js";
import { OBJExporter } from "three/examples/jsm/exporters/OBJExporter.js";
import { GLTFExporter } from "three/examples/jsm/exporters/GLTFExporter.js";
import type { VehicleDesign } from "../vehicle/types";
import { buildSolids } from "./mesh";
import { download, safeName } from "./download";

export type MeshFormat = "stl" | "obj" | "gltf";

export async function exportMesh(design: VehicleDesign, format: MeshFormat) {
  const group = new THREE.Group();
  for (const part of buildSolids(design).filter((p) => p.external)) {
    const mesh = new THREE.Mesh(part.geometry, new THREE.MeshStandardMaterial({ color: 0xc8ccd2 }));
    mesh.name = part.name;
    group.add(mesh);
  }
  if (format === "stl") group.scale.setScalar(1000);
  group.updateMatrixWorld(true);
  const file = `${safeName(design.name)}.${format}`;
  if (format === "stl") download(file, new STLExporter().parse(group, { binary: true }) as DataView<ArrayBuffer>, "model/stl");
  else if (format === "obj") download(file, new OBJExporter().parse(group), "text/plain");
  else download(file, JSON.stringify(await new GLTFExporter().parseAsync(group, { binary: false })), "model/gltf+json");
}
