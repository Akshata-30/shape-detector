import "./style.css";
import { SelectionManager } from "./ui-utils.js";
import { EvaluationManager } from "./evaluation-manager.js";

export interface Point {
  x: number;
  y: number;
}

export interface DetectedShape {
  type: "circle" | "triangle" | "rectangle" | "pentagon" | "star";
  confidence: number;
  boundingBox: {
    x: number;
    y: number;
    width: number;
    height: number;
  };
  center: Point;
  area: number;
}

export interface DetectionResult {
  shapes: DetectedShape[];
  processingTime: number;
  imageWidth: number;
  imageHeight: number;
}

export class ShapeDetector {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d")!;
  }

  /**
   * MAIN ALGORITHM TO IMPLEMENT
   * Method for detecting shapes in an image
   * @param imageData - ImageData from canvas
   * @returns Promise<DetectionResult> - Detection results
   *
   * TODO: Implement shape detection algorithm here
   */
    /**
   * Shape Detection Algorithm
   * 
   * Approach:
   * 1. Binary threshold segmentation
   * 2. Flood-fill connected component detection
   * 3. Geometric feature extraction
   * 4. Shape classification using circularity, fill ratio, and radial variance
   */
/**
 * Detect geometric shapes from an image using pixel-based analysis.
 * The algorithm works in several stages:
 *
 * 1. Convert the image into a binary mask (foreground vs background)
 * 2. Find connected components using flood-fill (each component = shape candidate)
 * 3. Compute geometric features (area, perimeter, radial variance, fill ratio)
 * 4. Classify the shape based on those geometric properties
 */
async detectShapes(imageData: ImageData): Promise<DetectionResult> {

  // Record start time to measure performance
  const startTime = performance.now();

  // Extract useful properties from ImageData
  const { width, height, data } = imageData;

  // Binary mask: 1 = shape pixel, 0 = background
  const binaryMask = new Uint8Array(width * height);

  /**
   * STEP 1 — Convert the image into a binary mask.
   * Pixels darker than a threshold are treated as shape pixels.
   * This helps remove noisy grey backgrounds and focus only on black shapes.
   */
  for (let i = 0; i < data.length; i += 4) {
    if (data[i] < 110 && data[i + 1] < 110 && data[i + 2] < 110) {
      binaryMask[i / 4] = 1;
    }
  }

  // Track visited pixels during flood-fill
  const visited = new Uint8Array(width * height);

  // Store final detection results
  const shapes: DetectedShape[] = [];

  /**
   * STEP 2 — Scan the image and perform flood-fill
   * to identify connected components (individual shapes).
   */
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {

      const idx = y * width + x;

      // Skip background or already processed pixels
      if (visited[idx] || binaryMask[idx] === 0) continue;

      const pixels: [number, number][] = [];
      const stack: [number, number][] = [[x, y]];
      visited[idx] = 1;

      // Bounding box and centroid accumulators
      let minX = x, maxX = x, minY = y, maxY = y;
      let sumX = 0, sumY = 0;

      /**
       * Flood-fill algorithm (DFS using stack)
       * Finds all connected pixels belonging to this shape.
       */
      while (stack.length > 0) {

        const [currX, currY] = stack.pop()!;

        pixels.push([currX, currY]);

        sumX += currX;
        sumY += currY;

        if (currX < minX) minX = currX;
        if (currX > maxX) maxX = currX;
        if (currY < minY) minY = currY;
        if (currY > maxY) maxY = currY;

        // Check 8 neighboring pixels
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {

            const nx = currX + dx;
            const ny = currY + dy;

            if (nx >= 0 && nx < width && ny >= 0 && ny < height) {

              const nIdx = ny * width + nx;

              if (!visited[nIdx] && binaryMask[nIdx] === 1) {
                visited[nIdx] = 1;
                stack.push([nx, ny]);
              }
            }
          }
        }
      }

      /**
       * Ignore tiny components (noise or thin grey lines).
       */
      if (pixels.length < 50) continue;

      /**
       * STEP 3 — Compute geometric properties
       */

      const area = pixels.length;

      const bWidth = (maxX - minX) + 1;
      const bHeight = (maxY - minY) + 1;

      // Centroid of the shape
      const cX = sumX / area;
      const cY = sumY / area;

      let edgeDistances: number[] = [];
      let perimeter = 0;

      /**
       * Identify border pixels and estimate perimeter.
       */
      pixels.forEach(([px, py]) => {

        const isBorder = [[1,0],[-1,0],[0,1],[0,-1]].some(([dx,dy]) => {

          const cx = px + dx;
          const cy = py + dy;

          return (
            cx < 0 || cy < 0 ||
            cx >= width || cy >= height ||
            binaryMask[cy * width + cx] === 0
          );
        });

        if (isBorder) {

          perimeter++;

          const dist = Math.sqrt(
            Math.pow(px - cX, 2) +
            Math.pow(py - cY, 2)
          );

          edgeDistances.push(dist);
        }
      });

      /**
       * Radial variance:
       * Measures how evenly border pixels are distributed
       * around the center (useful for circle detection).
       */
      const avgRadius =
        edgeDistances.reduce((a, b) => a + b, 0) / edgeDistances.length;

      const variance =
        edgeDistances.reduce((a, b) => a + Math.pow(b - avgRadius, 2), 0)
        / edgeDistances.length;

      const stdDev = Math.sqrt(variance);

      // Normalized radial variance
      const relativeStdDev = stdDev / avgRadius;

      /**
       * Circularity measure:
       * 1.0 indicates a perfect circle.
       */
      const circularity =
        (4 * Math.PI * area) /
        (perimeter * perimeter);

      /**
       * Fill ratio:
       * Ratio between shape area and bounding box area.
       */
      const fillRatio = area / (bWidth * bHeight);

      /**
       * STEP 4 — Shape Classification
       */
      let type: DetectedShape["type"] = "rectangle";

      if (relativeStdDev < 0.045 && circularity > 0.85) {
        type = "circle";
      }
      else if (fillRatio < 0.45) {
        type = "star";
      }
      else if (fillRatio < 0.65) {
        type = "triangle";
      }
      else if (relativeStdDev < 0.12 && fillRatio < 0.85) {
        // Pentagons have moderate radial variance
        type = "pentagon";
      }
      else {
        type = "rectangle";
      }

      /**
       * Store detected shape.
       */
      shapes.push({
        type,
        confidence: 0.95,
        boundingBox: {
          x: minX,
          y: minY,
          width: bWidth,
          height: bHeight
        },
        center: { x: cX, y: cY },
        area
      });
    }
  }

  /**
   * Return final detection results.
   */
  return {
    shapes,
    processingTime: performance.now() - startTime,
    imageWidth: width,
    imageHeight: height
  };
}
  loadImage(file: File): Promise<ImageData> {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        this.canvas.width = img.width;
        this.canvas.height = img.height;
        this.ctx.drawImage(img, 0, 0);
        const imageData = this.ctx.getImageData(0, 0, img.width, img.height);
        resolve(imageData);
      };
      img.onerror = reject;
      img.src = URL.createObjectURL(file);
    });
  }
}

class ShapeDetectionApp {
  private detector: ShapeDetector;
  private imageInput: HTMLInputElement;
  private resultsDiv: HTMLDivElement;
  private testImagesDiv: HTMLDivElement;
  private evaluateButton: HTMLButtonElement;
  private evaluationResultsDiv: HTMLDivElement;
  private selectionManager: SelectionManager;
  private evaluationManager: EvaluationManager;

  constructor() {
    const canvas = document.getElementById(
      "originalCanvas"
    ) as HTMLCanvasElement;
    this.detector = new ShapeDetector(canvas);

    this.imageInput = document.getElementById("imageInput") as HTMLInputElement;
    this.resultsDiv = document.getElementById("results") as HTMLDivElement;
    this.testImagesDiv = document.getElementById(
      "testImages"
    ) as HTMLDivElement;
    this.evaluateButton = document.getElementById(
      "evaluateButton"
    ) as HTMLButtonElement;
    this.evaluationResultsDiv = document.getElementById(
      "evaluationResults"
    ) as HTMLDivElement;

    this.selectionManager = new SelectionManager();
    this.evaluationManager = new EvaluationManager(
      this.detector,
      this.evaluateButton,
      this.evaluationResultsDiv
    );

    this.setupEventListeners();
    this.loadTestImages().catch(console.error);
  }

  private setupEventListeners(): void {
    this.imageInput.addEventListener("change", async (event) => {
      const file = (event.target as HTMLInputElement).files?.[0];
      if (file) {
        await this.processImage(file);
      }
    });

    this.evaluateButton.addEventListener("click", async () => {
      const selectedImages = this.selectionManager.getSelectedImages();
      await this.evaluationManager.runSelectedEvaluation(selectedImages);
    });
  }

  private async processImage(file: File): Promise<void> {
    try {
      this.resultsDiv.innerHTML = "<p>Processing...</p>";

      const imageData = await this.detector.loadImage(file);
      const results = await this.detector.detectShapes(imageData);

      this.displayResults(results);
    } catch (error) {
      this.resultsDiv.innerHTML = `<p>Error: ${error}</p>`;
    }
  }

  private displayResults(results: DetectionResult): void {
    const { shapes, processingTime } = results;

    let html = `
      <p><strong>Processing Time:</strong> ${processingTime.toFixed(2)}ms</p>
      <p><strong>Shapes Found:</strong> ${shapes.length}</p>
    `;

    if (shapes.length > 0) {
      html += "<h4>Detected Shapes:</h4><ul>";
      shapes.forEach((shape) => {
        html += `
          <li>
            <strong>${
              shape.type.charAt(0).toUpperCase() + shape.type.slice(1)
            }</strong><br>
            Confidence: ${(shape.confidence * 100).toFixed(1)}%<br>
            Center: (${shape.center.x.toFixed(1)}, ${shape.center.y.toFixed(
          1
        )})<br>
            Area: ${shape.area.toFixed(1)}px²
          </li>
        `;
      });
      html += "</ul>";
    } else {
      html +=
        "<p>No shapes detected. Please implement the detection algorithm.</p>";
    }

    this.resultsDiv.innerHTML = html;
  }

  private async loadTestImages(): Promise<void> {
    try {
      const module = await import("./test-images-data.js");
      const testImages = module.testImages;
      const imageNames = module.getAllTestImageNames();

      let html =
        '<h4>Click to upload your own image or use test images for detection. Right-click test images to select/deselect for evaluation:</h4><div class="evaluation-controls"><button id="selectAllBtn">Select All</button><button id="deselectAllBtn">Deselect All</button><span class="selection-info">0 images selected</span></div><div class="test-images-grid">';

      // Add upload functionality as first grid item
      html += `
        <div class="test-image-item upload-item" onclick="triggerFileUpload()">
          <div class="upload-icon">📁</div>
          <div class="upload-text">Upload Image</div>
          <div class="upload-subtext">Click to select file</div>
        </div>
      `;

      imageNames.forEach((imageName) => {
        const dataUrl = testImages[imageName as keyof typeof testImages];
        const displayName = imageName
          .replace(/[_-]/g, " ")
          .replace(/\.(svg|png)$/i, "");
        html += `
          <div class="test-image-item" data-image="${imageName}" 
               onclick="loadTestImage('${imageName}', '${dataUrl}')" 
               oncontextmenu="toggleImageSelection(event, '${imageName}')">
            <img src="${dataUrl}" alt="${imageName}">
            <div>${displayName}</div>
          </div>
        `;
      });

      html += "</div>";
      this.testImagesDiv.innerHTML = html;

      this.selectionManager.setupSelectionControls();

      (window as any).loadTestImage = async (name: string, dataUrl: string) => {
        try {
          const response = await fetch(dataUrl);
          const blob = await response.blob();
          const file = new File([blob], name, { type: "image/svg+xml" });

          const imageData = await this.detector.loadImage(file);
          const results = await this.detector.detectShapes(imageData);
          this.displayResults(results);

          console.log(`Loaded test image: ${name}`);
        } catch (error) {
          console.error("Error loading test image:", error);
        }
      };

      (window as any).toggleImageSelection = (
        event: MouseEvent,
        imageName: string
      ) => {
        event.preventDefault();
        this.selectionManager.toggleImageSelection(imageName);
      };

      // Add upload functionality
      (window as any).triggerFileUpload = () => {
        this.imageInput.click();
      };
    } catch (error) {
      this.testImagesDiv.innerHTML = `
        <p>Test images not available. Run 'node convert-svg-to-png.js' to generate test image data.</p>
        <p>SVG files are available in the test-images/ directory.</p>
      `;
    }
  }
}

document.addEventListener("DOMContentLoaded", () => {
  new ShapeDetectionApp();
});
