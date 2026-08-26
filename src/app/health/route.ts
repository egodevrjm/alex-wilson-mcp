import { DATASETS, DATASET_IDS } from "@/lib/catalog";
import { loadDataset } from "@/lib/data-store";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const datasets = DATASET_IDS.map((id) => {
      const actualRows = loadDataset(id).length;
      return {
        id,
        expected_rows: DATASETS[id].rows,
        actual_rows: actualRows,
        valid: actualRows === DATASETS[id].rows,
      };
    });
    const valid = datasets.every((dataset) => dataset.valid);
    return Response.json(
      {
        status: valid ? "healthy" : "degraded",
        access: "read_only",
        datasets,
      },
      {
        status: valid ? 200 : 503,
        headers: { "X-Robots-Tag": "noindex, nofollow" },
      },
    );
  } catch (error) {
    return Response.json(
      {
        status: "unhealthy",
        error: error instanceof Error ? error.message : "Unknown health-check error",
      },
      {
        status: 500,
        headers: { "X-Robots-Tag": "noindex, nofollow" },
      },
    );
  }
}
