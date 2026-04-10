// ============================================
// TYPE DEFINITIONS
// ============================================

type Tool = "pen" | "rect" | "circle" | "arrow" | "text" | "eraser";
type AnnotationType = "pin" | "area" | "arrow" | "highlight";

interface Point {
  x: number;
  y: number;
}

interface BoundingBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface DrawAction {
  imageData: ImageData;
  annotations: Annotation[];
}

interface Annotation {
  id: string;
  type: AnnotationType;
  number: number;
  position: Point;
  bounds: BoundingBox;
  points?: Point[];
  startPoint?: Point;
  endPoint?: Point;
  feedback: string;
  createdAt: number;
}

interface Page {
  id: string;
  name: string;
  imageData: ImageData | null;
  undoStack: DrawAction[];
  redoStack: DrawAction[];
  backgroundImage: HTMLImageElement | null;
  annotations: Annotation[];
  createdAt: number;
  width: number;    // 페이지별 개별 캔버스 너비
  height: number;   // 페이지별 개별 캔버스 높이
  url?: string;     // iframe용 URL (외부 페이지 미리보기)
}

interface PageSubmitData {
  id: string;
  name: string;
  image: string;
  width: number;
  height: number;
  annotations: Array<{
    id: string;
    type: string;
    number: number;
    bounds: BoundingBox;
    feedback: string;
  }>;
}

// ============================================
// DESIGN TEMPLATES (디자인 템플릿 사전 정의)
// ============================================

const TEMPLATES: Record<string, { width: number; height: number; name: string }> = {
  "web": { width: 1440, height: 900, name: "웹 페이지" },
  "mobile": { width: 390, height: 844, name: "모바일 화면" },
  "ecommerce": { width: 750, height: 3000, name: "상세페이지" },
  "card-news": { width: 1080, height: 1080, name: "카드뉴스" },
  "social": { width: 1080, height: 1350, name: "소셜 미디어" },
  "poster": { width: 1080, height: 1920, name: "포스터" },
};

// ============================================
// UTILITY FUNCTIONS
// ============================================

function generateId(): string {
  return `${Date.now()}-${Math.random().toString(36).substring(2, 11)}`;
}

function escapeHtml(str: string): string {
  const div = document.createElement("div");
  div.textContent = str;
  return div.innerHTML;
}

function distanceBetweenPoints(a: Point, b: Point): number {
  return Math.sqrt((a.x - b.x) ** 2 + (a.y - b.y) ** 2);
}

// ============================================
// ANNOTATION RENDERER
// ============================================

class AnnotationRenderer {
  private ctx: CanvasRenderingContext2D;
  private readonly COLORS = {
    default: "#FF6B35",
    selected: "#00D4FF",
    hover: "#FFD700",
  };
  private readonly PIN_RADIUS = 14;

  constructor(canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext("2d")!;
  }

  clear(): void {
    this.ctx.clearRect(0, 0, this.ctx.canvas.width, this.ctx.canvas.height);
  }

  renderAll(annotations: Annotation[], selectedId: string | null): void {
    this.clear();
    // Render unselected first, then selected on top
    for (const ann of annotations) {
      if (ann.id !== selectedId) {
        this.render(ann, false);
      }
    }
    if (selectedId) {
      const selected = annotations.find((a) => a.id === selectedId);
      if (selected) this.render(selected, true);
    }
  }

  render(ann: Annotation, isSelected: boolean): void {
    const color = isSelected ? this.COLORS.selected : this.COLORS.default;

    switch (ann.type) {
      case "pin":
        this.renderPin(ann, color, isSelected);
        break;
      case "area":
        this.renderArea(ann, color, isSelected);
        break;
      case "arrow":
        this.renderArrow(ann, color, isSelected);
        break;
      case "highlight":
        this.renderHighlight(ann, color);
        break;
    }
  }

  private renderPin(ann: Annotation, color: string, isSelected: boolean): void {
    const { position, number } = ann;

    // Selection glow
    if (isSelected) {
      this.ctx.shadowColor = color;
      this.ctx.shadowBlur = 15;
    }

    // Pin circle
    this.ctx.beginPath();
    this.ctx.arc(position.x, position.y, this.PIN_RADIUS, 0, Math.PI * 2);
    this.ctx.fillStyle = color;
    this.ctx.fill();
    this.ctx.strokeStyle = "#FFFFFF";
    this.ctx.lineWidth = 2;
    this.ctx.stroke();

    // Number
    this.ctx.shadowBlur = 0;
    this.ctx.fillStyle = "#FFFFFF";
    this.ctx.font = "bold 12px sans-serif";
    this.ctx.textAlign = "center";
    this.ctx.textBaseline = "middle";
    this.ctx.fillText(String(number), position.x, position.y);
  }

  private renderArea(
    ann: Annotation,
    color: string,
    isSelected: boolean,
  ): void {
    const { bounds, number } = ann;

    // Dashed rectangle
    this.ctx.setLineDash([6, 4]);
    this.ctx.strokeStyle = color;
    this.ctx.lineWidth = 2;
    this.ctx.strokeRect(bounds.x, bounds.y, bounds.width, bounds.height);
    this.ctx.setLineDash([]);

    // Semi-transparent fill
    this.ctx.fillStyle = color + "20";
    this.ctx.fillRect(bounds.x, bounds.y, bounds.width, bounds.height);

    // Number badge
    this.renderBadge(bounds.x + 12, bounds.y + 12, number, color);

    // Selection handles
    if (isSelected) {
      this.renderHandles(bounds);
    }
  }

  private renderArrow(
    ann: Annotation,
    color: string,
    isSelected: boolean,
  ): void {
    if (!ann.startPoint || !ann.endPoint) return;

    const { startPoint, endPoint, number } = ann;

    if (isSelected) {
      this.ctx.shadowColor = color;
      this.ctx.shadowBlur = 8;
    }

    // Arrow line
    this.ctx.beginPath();
    this.ctx.moveTo(startPoint.x, startPoint.y);
    this.ctx.lineTo(endPoint.x, endPoint.y);
    this.ctx.strokeStyle = color;
    this.ctx.lineWidth = 3;
    this.ctx.stroke();

    // Arrowhead
    const angle = Math.atan2(
      endPoint.y - startPoint.y,
      endPoint.x - startPoint.x,
    );
    const headLength = 15;
    this.ctx.beginPath();
    this.ctx.moveTo(endPoint.x, endPoint.y);
    this.ctx.lineTo(
      endPoint.x - headLength * Math.cos(angle - Math.PI / 6),
      endPoint.y - headLength * Math.sin(angle - Math.PI / 6),
    );
    this.ctx.lineTo(
      endPoint.x - headLength * Math.cos(angle + Math.PI / 6),
      endPoint.y - headLength * Math.sin(angle + Math.PI / 6),
    );
    this.ctx.closePath();
    this.ctx.fillStyle = color;
    this.ctx.fill();

    this.ctx.shadowBlur = 0;

    // Number badge at midpoint
    const midX = (startPoint.x + endPoint.x) / 2;
    const midY = (startPoint.y + endPoint.y) / 2;
    this.renderBadge(midX, midY - 15, number, color);
  }

  private renderHighlight(ann: Annotation, color: string): void {
    if (!ann.points || ann.points.length < 2) return;

    const { points, number } = ann;

    this.ctx.beginPath();
    this.ctx.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length; i++) {
      this.ctx.lineTo(points[i].x, points[i].y);
    }
    this.ctx.strokeStyle = color + "80";
    this.ctx.lineWidth = 20;
    this.ctx.lineCap = "round";
    this.ctx.lineJoin = "round";
    this.ctx.stroke();

    // Number badge
    this.renderBadge(points[0].x, points[0].y - 20, number, color);
  }

  private renderBadge(
    x: number,
    y: number,
    number: number,
    color: string,
  ): void {
    this.ctx.beginPath();
    this.ctx.arc(x, y, 10, 0, Math.PI * 2);
    this.ctx.fillStyle = color;
    this.ctx.fill();
    this.ctx.strokeStyle = "#FFFFFF";
    this.ctx.lineWidth = 1.5;
    this.ctx.stroke();

    this.ctx.fillStyle = "#FFFFFF";
    this.ctx.font = "bold 10px sans-serif";
    this.ctx.textAlign = "center";
    this.ctx.textBaseline = "middle";
    this.ctx.fillText(String(number), x, y);
  }

  private renderHandles(bounds: BoundingBox): void {
    const size = 6;
    const handles = [
      { x: bounds.x, y: bounds.y },
      { x: bounds.x + bounds.width, y: bounds.y },
      { x: bounds.x, y: bounds.y + bounds.height },
      { x: bounds.x + bounds.width, y: bounds.y + bounds.height },
    ];

    for (const h of handles) {
      this.ctx.fillStyle = "#FFFFFF";
      this.ctx.fillRect(h.x - size / 2, h.y - size / 2, size, size);
      this.ctx.strokeStyle = this.COLORS.selected;
      this.ctx.lineWidth = 1;
      this.ctx.strokeRect(h.x - size / 2, h.y - size / 2, size, size);
    }
  }
}

// ============================================
// HIT TESTER
// ============================================

class HitTester {
  private readonly PIN_RADIUS = 18;
  private readonly LINE_TOLERANCE = 10;

  test(point: Point, annotations: Annotation[]): Annotation | null {
    // Test in reverse (newest on top)
    for (let i = annotations.length - 1; i >= 0; i--) {
      if (this.isHit(point, annotations[i])) {
        return annotations[i];
      }
    }
    return null;
  }

  private isHit(point: Point, ann: Annotation): boolean {
    // Quick bounds check
    if (!this.inBounds(point, ann.bounds)) return false;

    switch (ann.type) {
      case "pin":
        return distanceBetweenPoints(point, ann.position) <= this.PIN_RADIUS;
      case "area":
        return true; // Already passed bounds
      case "arrow":
        if (!ann.startPoint || !ann.endPoint) return false;
        return this.onLine(point, ann.startPoint, ann.endPoint);
      case "highlight":
        if (!ann.points || ann.points.length < 2) return false;
        return this.onPath(point, ann.points);
      default:
        return false;
    }
  }

  private inBounds(point: Point, bounds: BoundingBox): boolean {
    return (
      point.x >= bounds.x - 5 &&
      point.x <= bounds.x + bounds.width + 5 &&
      point.y >= bounds.y - 5 &&
      point.y <= bounds.y + bounds.height + 5
    );
  }

  private onLine(point: Point, start: Point, end: Point): boolean {
    const dist = this.pointToLineDistance(point, start, end);
    return dist <= this.LINE_TOLERANCE;
  }

  private onPath(point: Point, points: Point[]): boolean {
    for (let i = 0; i < points.length - 1; i++) {
      if (this.pointToLineDistance(point, points[i], points[i + 1]) <= 15) {
        return true;
      }
    }
    return false;
  }

  private pointToLineDistance(p: Point, a: Point, b: Point): number {
    const A = p.x - a.x;
    const B = p.y - a.y;
    const C = b.x - a.x;
    const D = b.y - a.y;

    const dot = A * C + B * D;
    const lenSq = C * C + D * D;
    let param = lenSq !== 0 ? dot / lenSq : -1;

    let xx: number, yy: number;
    if (param < 0) {
      xx = a.x;
      yy = a.y;
    } else if (param > 1) {
      xx = b.x;
      yy = b.y;
    } else {
      xx = a.x + param * C;
      yy = a.y + param * D;
    }

    return Math.sqrt((p.x - xx) ** 2 + (p.y - yy) ** 2);
  }
}

// ============================================
// MAIN CANVAS CLASS
// ============================================

class ShowMeCanvas {
  // Canvases
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private annotationCanvas: HTMLCanvasElement;
  private annotationRenderer: AnnotationRenderer;
  private hitTester: HitTester;

  // Drawing state
  private currentTool: Tool = "pen";
  private isDrawing = false;
  private startPoint: Point = { x: 0, y: 0 };
  private lastPoint: Point = { x: 0, y: 0 };
  private color = "#000000";
  private brushSize = 3;

  // Annotation state
  private annotationMode = false;
  private currentAnnotationType: AnnotationType = "pin";
  private selectedAnnotationId: string | null = null;
  private isCreatingAnnotation = false;
  private highlightPoints: Point[] = [];
  private nextAnnotationNumber = 1;

  // Page state
  private pages: Page[] = [];
  private currentPageIndex = 0;

  // Text modal
  private textPoint: Point = { x: 0, y: 0 };

  // Resize debounce
  private resizeTimeout: number | null = null;

  // Animation timeouts
  private flashTimeoutId: number | null = null;
  private errorToastTimeout: number | null = null;

  // Overview 모드 상태 (기본: 전체보기)
  private isOverviewMode = true;
  private pageNotes: Map<string, string> = new Map();

  // Overview 캔버스 뷰포트 변환 상태
  private overviewScale = 1;
  private overviewPanX = 0;
  private overviewPanY = 0;
  private isDraggingOverview = false;
  private lastMouseX = 0;
  private lastMouseY = 0;
  private overviewEventsBound = false;

  // Overview 프레임 레이아웃 상수
  private readonly FRAME_GAP = 40;
  private readonly FRAME_PADDING = 20;
  private readonly FRAMES_PER_ROW = 3;

  // Overview 프레임 이미지 캐시 (ImageData -> HTMLImageElement)
  private overviewImageCache: Map<string, HTMLImageElement> = new Map();

  // 버전 관리 상태
  private versions: Record<string, string> = {};  // 버전명 -> 디렉토리 경로
  private currentVersion: string = '';

  // Overview 프레임 레이아웃 캐시 (더블클릭 히트 테스트용)
  private _frameLayouts: Array<{ x: number; y: number; w: number; h: number }> = [];

  // Zoom and pan state
  private scale = 1.0;
  private minScale = 0.25;
  private maxScale = 4.0;
  private scaleStep = 0.1;
  private panOffset: Point = { x: 0, y: 0 };
  private isPanning = false;
  private lastPanPoint: Point = { x: 0, y: 0 };
  private spaceHeld = false;
  private canvasWrapper: HTMLElement | null = null;

  constructor() {
    this.canvas = document.getElementById("canvas") as HTMLCanvasElement;
    this.ctx = this.canvas.getContext("2d")!;
    this.annotationCanvas = document.getElementById(
      "annotation-canvas",
    ) as HTMLCanvasElement;
    this.annotationRenderer = new AnnotationRenderer(this.annotationCanvas);
    this.hitTester = new HitTester();
    this.canvasWrapper = document.querySelector(".canvas-wrapper");

    this.initCanvas();
    this.bindEvents();
    this.createInitialPage();
    this.renderPageSidebar();
    this.renderFeedbackSidebar();
    this.loadPreloadImages();
    this.switchToOverviewMode(); // 기본 전체보기 모드로 시작
  }

  private initCanvas(): void {
    const container = document.querySelector(".canvas-wrapper") as HTMLElement;
    const maxWidth = Math.min(1200, window.innerWidth - 420);
    const maxHeight = Math.min(800, window.innerHeight - 200);

    this.canvas.width = maxWidth;
    this.canvas.height = maxHeight;
    this.annotationCanvas.width = maxWidth;
    this.annotationCanvas.height = maxHeight;

    this.ctx.fillStyle = "#ffffff";
    this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    this.ctx.lineCap = "round";
    this.ctx.lineJoin = "round";
  }

  private createInitialPage(): void {
    const page = this.createPage("페이지 1");
    this.pages.push(page);
    this.saveState();
  }

  private createPage(name: string): Page {
    return {
      id: generateId(),
      name,
      imageData: null,
      undoStack: [],
      redoStack: [],
      backgroundImage: null,
      annotations: [],
      createdAt: Date.now(),
      width: this.canvas.width,   // 현재 캔버스 크기를 페이지에 저장
      height: this.canvas.height,
    };
  }

  private get currentPage(): Page {
    return this.pages[this.currentPageIndex];
  }

  // ============================================
  // EVENT BINDING
  // ============================================

  private bindEvents(): void {
    // Main canvas events
    this.canvas.addEventListener("mousedown", this.onMouseDown.bind(this));
    this.canvas.addEventListener("mousemove", this.onMouseMove.bind(this));
    this.canvas.addEventListener("mouseup", this.onMouseUp.bind(this));
    this.canvas.addEventListener("mouseleave", this.onMouseUp.bind(this));

    // Touch support
    this.canvas.addEventListener("touchstart", this.onTouchStart.bind(this));
    this.canvas.addEventListener("touchmove", this.onTouchMove.bind(this));
    this.canvas.addEventListener("touchend", this.onMouseUp.bind(this));

    // Annotation canvas events
    this.annotationCanvas.addEventListener(
      "mousedown",
      this.onAnnotationMouseDown.bind(this),
    );
    this.annotationCanvas.addEventListener(
      "mousemove",
      this.onAnnotationMouseMove.bind(this),
    );
    this.annotationCanvas.addEventListener(
      "mouseup",
      this.onAnnotationMouseUp.bind(this),
    );

    // Drawing tool buttons
    document
      .getElementById("tool-pen")!
      .addEventListener("click", () => this.setTool("pen"));
    document
      .getElementById("tool-rect")!
      .addEventListener("click", () => this.setTool("rect"));
    document
      .getElementById("tool-circle")!
      .addEventListener("click", () => this.setTool("circle"));
    document
      .getElementById("tool-arrow")!
      .addEventListener("click", () => this.setTool("arrow"));
    document
      .getElementById("tool-text")!
      .addEventListener("click", () => this.setTool("text"));
    document
      .getElementById("tool-eraser")!
      .addEventListener("click", () => this.setTool("eraser"));

    // Annotation tool buttons
    document
      .getElementById("tool-pin")!
      .addEventListener("click", () => this.setAnnotationTool("pin"));
    document
      .getElementById("tool-area")!
      .addEventListener("click", () => this.setAnnotationTool("area"));
    document
      .getElementById("tool-ann-arrow")!
      .addEventListener("click", () => this.setAnnotationTool("arrow"));
    document
      .getElementById("tool-highlight")!
      .addEventListener("click", () => this.setAnnotationTool("highlight"));
    document
      .getElementById("toggle-annotation-mode")!
      .addEventListener("click", () => this.toggleAnnotationMode());

    // Color and size
    const colorPicker = document.getElementById(
      "color-picker",
    ) as HTMLInputElement;
    colorPicker.addEventListener("input", (e) => {
      this.color = (e.target as HTMLInputElement).value;
    });

    const brushSizeInput = document.getElementById(
      "brush-size",
    ) as HTMLInputElement;
    const brushSizeLabel = document.getElementById("brush-size-label")!;
    brushSizeInput.addEventListener("input", (e) => {
      this.brushSize = parseInt((e.target as HTMLInputElement).value);
      brushSizeLabel.textContent = `${this.brushSize}px`;
    });

    // Actions
    document
      .getElementById("btn-undo")!
      .addEventListener("click", () => this.undo());
    document
      .getElementById("btn-redo")!
      .addEventListener("click", () => this.redo());
    document
      .getElementById("btn-clear")!
      .addEventListener("click", () => this.clear());
    document.getElementById("btn-import")!.addEventListener("click", () => {
      document.getElementById("file-input")!.click();
    });
    document
      .getElementById("file-input")!
      .addEventListener("change", this.onFileImport.bind(this));

    // Page management
    document
      .getElementById("btn-add-page")!
      .addEventListener("click", () => this.showAddPageMenu());
    document
      .getElementById("add-blank-page")!
      .addEventListener("click", () => this.addBlankPage());
    document.getElementById("add-image-page")!.addEventListener("click", () => {
      document.getElementById("page-file-input")!.click();
    });
    document
      .getElementById("page-file-input")!
      .addEventListener("change", this.onPageImageImport.bind(this));

    // Send/Cancel
    document
      .getElementById("btn-send")!
      .addEventListener("click", () => this.sendToServer());
    document
      .getElementById("btn-cancel")!
      .addEventListener("click", () => this.cancel());

    // Text modal
    document
      .getElementById("text-submit")!
      .addEventListener("click", () => this.submitText());
    document.getElementById("text-input")!.addEventListener("keydown", (e) => {
      if (e.key === "Enter") this.submitText();
      if (e.key === "Escape") this.hideTextModal();
    });

    // Annotation feedback modal
    document
      .getElementById("annotation-modal-save")!
      .addEventListener("click", () => this.saveAnnotationFeedback());
    document
      .getElementById("annotation-modal-skip")!
      .addEventListener("click", () => this.skipAnnotationFeedback());
    document
      .getElementById("annotation-modal-close")!
      .addEventListener("click", () => this.hideAnnotationFeedbackModal());
    document
      .getElementById("annotation-feedback-input")!
      .addEventListener("keydown", (e) => {
        if (e.key === "Escape") this.hideAnnotationFeedbackModal();
        // Ctrl+Enter to save
        if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
          e.preventDefault();
          this.saveAnnotationFeedback();
        }
      });

    // Popover
    document
      .getElementById("popover-close")!
      .addEventListener("click", () => this.hidePopover());
    document
      .getElementById("popover-save")!
      .addEventListener("click", () => this.savePopoverFeedback());

    // Sidebar toggle
    document.getElementById("sidebar-toggle")!.addEventListener("click", () => {
      document
        .getElementById("feedback-sidebar")!
        .classList.toggle("collapsed");
    });

    // Zoom controls
    document
      .getElementById("zoom-in")!
      .addEventListener("click", () => this.zoomIn());
    document
      .getElementById("zoom-out")!
      .addEventListener("click", () => this.zoomOut());
    document
      .getElementById("zoom-fit")!
      .addEventListener("click", () => this.zoomFit());
    document
      .getElementById("zoom-reset")!
      .addEventListener("click", () => this.zoomReset());

    // Zoom with mouse wheel (Ctrl + scroll)
    this.canvas.addEventListener("wheel", this.onWheel.bind(this), {
      passive: false,
    });
    this.annotationCanvas.addEventListener("wheel", this.onWheel.bind(this), {
      passive: false,
    });

    // Keyboard shortcuts
    document.addEventListener("keydown", this.onKeyDown.bind(this));
    document.addEventListener("keyup", this.onKeyUp.bind(this));
    document.addEventListener("paste", this.onPaste.bind(this));

    // Overview 모드 토글
    document
      .getElementById("btn-overview")!
      .addEventListener("click", () => this.toggleOverviewMode());

    // 전체보기로 돌아가기 버튼
    document.getElementById("btn-back-to-overview")?.addEventListener("click", () => this.switchToOverviewMode());

    // 디자인 템플릿 버튼 이벤트
    document.querySelectorAll(".template-option").forEach((btn) => {
      btn.addEventListener("click", () => {
        const key = (btn as HTMLElement).dataset.template;
        if (key) this.createPageFromTemplate(key);
      });
    });

    // Click outside to close menus
    document.addEventListener("click", (e) => {
      const addMenu = document.getElementById("add-page-menu")!;
      const addBtn = document.getElementById("btn-add-page")!;
      if (
        !addMenu.contains(e.target as Node) &&
        !addBtn.contains(e.target as Node)
      ) {
        addMenu.classList.add("hidden");
      }
    });

    // Window resize with debouncing
    window.addEventListener("resize", () => {
      if (this.resizeTimeout) {
        clearTimeout(this.resizeTimeout);
      }
      this.resizeTimeout = window.setTimeout(() => {
        this.handleResize();
        this.resizeTimeout = null;
      }, 150);
    });
  }

  // ============================================
  // TOOL MANAGEMENT
  // ============================================

  private setTool(tool: Tool): void {
    this.currentTool = tool;
    this.annotationMode = false;
    this.updateToolUI();
    document
      .querySelector(".canvas-wrapper")!
      .classList.remove("annotation-mode");
    this.canvas.style.cursor = tool === "text" ? "text" : "crosshair";
  }

  private setAnnotationTool(type: AnnotationType): void {
    this.currentAnnotationType = type;
    this.annotationMode = true;
    this.updateToolUI();
    document.querySelector(".canvas-wrapper")!.classList.add("annotation-mode");
    this.annotationCanvas.style.cursor = "crosshair";
  }

  private toggleAnnotationMode(): void {
    this.annotationMode = !this.annotationMode;
    this.updateToolUI();
    document
      .querySelector(".canvas-wrapper")!
      .classList.toggle("annotation-mode", this.annotationMode);
  }

  private updateToolUI(): void {
    document
      .querySelectorAll(".tool-btn, .ann-tool-btn")
      .forEach((btn) => btn.classList.remove("active"));

    if (this.annotationMode) {
      document
        .getElementById("toggle-annotation-mode")!
        .classList.add("active");
      document
        .getElementById(
          `tool-${this.currentAnnotationType === "arrow" ? "ann-arrow" : this.currentAnnotationType}`,
        )
        ?.classList.add("active");
    } else {
      document
        .getElementById(`tool-${this.currentTool}`)
        ?.classList.add("active");
    }
  }

  // ============================================
  // ZOOM AND PAN
  // ============================================

  private setZoom(newScale: number): void {
    this.scale = Math.max(this.minScale, Math.min(this.maxScale, newScale));
    this.applyTransform();
    this.updateZoomDisplay();
  }

  private zoomIn(): void {
    this.setZoom(this.scale + this.scaleStep);
  }

  private zoomOut(): void {
    this.setZoom(this.scale - this.scaleStep);
  }

  private zoomReset(): void {
    this.scale = 1.0;
    this.panOffset = { x: 0, y: 0 };
    this.applyTransform();
    this.updateZoomDisplay();
  }

  private zoomFit(): void {
    const container = document.querySelector(
      ".canvas-container",
    ) as HTMLElement;
    if (!container) return;

    const containerRect = container.getBoundingClientRect();
    const padding = 40;
    const availableWidth = containerRect.width - padding * 2;
    const availableHeight = containerRect.height - padding * 2;

    const scaleX = availableWidth / this.canvas.width;
    const scaleY = availableHeight / this.canvas.height;
    const fitScale = Math.min(scaleX, scaleY, 1);

    this.scale = fitScale;
    this.panOffset = { x: 0, y: 0 };
    this.applyTransform();
    this.updateZoomDisplay();
  }

  private applyTransform(): void {
    if (!this.canvasWrapper) return;
    this.canvasWrapper.style.transform = `translate(${this.panOffset.x}px, ${this.panOffset.y}px) scale(${this.scale})`;
    this.canvasWrapper.style.transformOrigin = "center center";
  }

  private updateZoomDisplay(): void {
    const zoomLevel = document.getElementById("zoom-level");
    if (zoomLevel) {
      zoomLevel.textContent = `${Math.round(this.scale * 100)}%`;
    }
  }

  private startPan(e: MouseEvent): void {
    if (e.button === 1 || this.spaceHeld) {
      this.isPanning = true;
      this.lastPanPoint = { x: e.clientX, y: e.clientY };
      if (this.canvasWrapper) {
        this.canvasWrapper.style.cursor = "grabbing";
      }
      e.preventDefault();
    }
  }

  private doPan(e: MouseEvent): void {
    if (!this.isPanning) return;
    const dx = e.clientX - this.lastPanPoint.x;
    const dy = e.clientY - this.lastPanPoint.y;
    this.panOffset.x += dx;
    this.panOffset.y += dy;
    this.lastPanPoint = { x: e.clientX, y: e.clientY };
    this.applyTransform();
  }

  private endPan(): void {
    this.isPanning = false;
    if (this.canvasWrapper) {
      this.canvasWrapper.style.cursor = this.spaceHeld ? "grab" : "";
    }
  }

  // ============================================
  // DRAWING EVENTS
  // ============================================

  private getPoint(e: MouseEvent | Touch): Point {
    const rect = this.canvas.getBoundingClientRect();
    // CSS 표시 크기와 canvas 내부 해상도 비율로 좌표 변환
    // getBoundingClientRect()는 wrapper transform(zoom)도 반영하므로 별도 scale 나누기 불필요
    return {
      x: (e.clientX - rect.left) * (this.canvas.width / rect.width),
      y: (e.clientY - rect.top) * (this.canvas.height / rect.height),
    };
  }

  private onMouseDown(e: MouseEvent): void {
    // Pan with middle mouse button or space key
    if (e.button === 1 || this.spaceHeld) {
      e.preventDefault();
      this.startPan(e);
      return;
    }
    if (this.annotationMode) return;
    const point = this.getPoint(e);
    this.startDrawing(point);
  }

  private onTouchStart(e: TouchEvent): void {
    if (this.annotationMode) return;
    e.preventDefault();
    const point = this.getPoint(e.touches[0]);
    this.startDrawing(point);
  }

  private startDrawing(point: Point): void {
    if (this.currentTool === "text") {
      this.showTextModal(point);
      return;
    }

    this.isDrawing = true;
    this.startPoint = point;
    this.lastPoint = point;

    if (this.currentTool === "pen" || this.currentTool === "eraser") {
      this.ctx.beginPath();
      this.ctx.moveTo(point.x, point.y);
    }
  }

  private onMouseMove(e: MouseEvent): void {
    if (this.isPanning) {
      this.doPan(e);
      return;
    }
    if (!this.isDrawing || this.annotationMode) return;
    const point = this.getPoint(e);
    this.draw(point);
  }

  private onTouchMove(e: TouchEvent): void {
    if (!this.isDrawing || this.annotationMode) return;
    e.preventDefault();
    const point = this.getPoint(e.touches[0]);
    this.draw(point);
  }

  private draw(point: Point): void {
    if (this.currentTool === "pen" || this.currentTool === "eraser") {
      this.ctx.strokeStyle =
        this.currentTool === "eraser" ? "#ffffff" : this.color;
      this.ctx.lineWidth =
        this.currentTool === "eraser" ? this.brushSize * 3 : this.brushSize;
      this.ctx.lineTo(point.x, point.y);
      this.ctx.stroke();
      this.ctx.beginPath();
      this.ctx.moveTo(point.x, point.y);
    } else {
      this.restoreLastState();
      this.drawShape(this.startPoint, point, true);
    }
    this.lastPoint = point;
  }

  private onMouseUp(): void {
    if (this.isPanning) {
      this.endPan();
      return;
    }
    if (!this.isDrawing) return;
    this.isDrawing = false;

    if (
      this.currentTool !== "pen" &&
      this.currentTool !== "eraser" &&
      this.currentTool !== "text"
    ) {
      this.restoreLastState();
      this.drawShape(this.startPoint, this.lastPoint, false);
    }

    this.saveState();
  }

  private drawShape(start: Point, end: Point, isPreview: boolean): void {
    this.ctx.strokeStyle = this.color;
    this.ctx.lineWidth = this.brushSize;

    if (isPreview) {
      this.ctx.setLineDash([5, 5]);
    } else {
      this.ctx.setLineDash([]);
    }

    switch (this.currentTool) {
      case "rect":
        this.ctx.strokeRect(start.x, start.y, end.x - start.x, end.y - start.y);
        break;
      case "circle":
        const radiusX = Math.abs(end.x - start.x) / 2;
        const radiusY = Math.abs(end.y - start.y) / 2;
        const centerX = start.x + (end.x - start.x) / 2;
        const centerY = start.y + (end.y - start.y) / 2;
        this.ctx.beginPath();
        this.ctx.ellipse(centerX, centerY, radiusX, radiusY, 0, 0, Math.PI * 2);
        this.ctx.stroke();
        break;
      case "arrow":
        this.drawArrow(start, end);
        break;
    }

    this.ctx.setLineDash([]);
  }

  private drawArrow(start: Point, end: Point): void {
    const headLength = 15;
    const angle = Math.atan2(end.y - start.y, end.x - start.x);

    this.ctx.beginPath();
    this.ctx.moveTo(start.x, start.y);
    this.ctx.lineTo(end.x, end.y);
    this.ctx.stroke();

    this.ctx.beginPath();
    this.ctx.moveTo(end.x, end.y);
    this.ctx.lineTo(
      end.x - headLength * Math.cos(angle - Math.PI / 6),
      end.y - headLength * Math.sin(angle - Math.PI / 6),
    );
    this.ctx.moveTo(end.x, end.y);
    this.ctx.lineTo(
      end.x - headLength * Math.cos(angle + Math.PI / 6),
      end.y - headLength * Math.sin(angle + Math.PI / 6),
    );
    this.ctx.stroke();
  }

  // ============================================
  // ANNOTATION EVENTS
  // ============================================

  private onAnnotationMouseDown(e: MouseEvent): void {
    if (!this.annotationMode) return;

    const point = this.getPoint(e);
    const hit = this.hitTester.test(point, this.currentPage.annotations);

    if (hit) {
      this.selectAnnotation(hit.id);
      this.showPopover(hit, e.clientX, e.clientY);
    } else {
      this.isCreatingAnnotation = true;
      this.startPoint = point;
      this.highlightPoints = [point];
      this.selectedAnnotationId = null;
      this.hidePopover();
    }

    this.renderAnnotations();
  }

  private onAnnotationMouseMove(e: MouseEvent): void {
    if (!this.isCreatingAnnotation) return;

    const point = this.getPoint(e);

    if (this.currentAnnotationType === "highlight") {
      this.highlightPoints.push(point);
    }

    this.lastPoint = point;
    this.renderAnnotationPreview(point);
  }

  // 드래그 중 어노테이션 프리뷰 렌더링 (반투명)
  private renderAnnotationPreview(currentPoint: Point): void {
    // 기존 어노테이션 다시 그리기
    this.annotationRenderer.renderAll(
      this.currentPage.annotations,
      this.selectedAnnotationId,
    );

    const ctx = this.annotationCanvas.getContext("2d")!;
    ctx.save();
    ctx.globalAlpha = 0.5;
    const previewColor = "#FF6B35";

    switch (this.currentAnnotationType) {
      case "area": {
        const x = Math.min(this.startPoint.x, currentPoint.x);
        const y = Math.min(this.startPoint.y, currentPoint.y);
        const w = Math.abs(currentPoint.x - this.startPoint.x);
        const h = Math.abs(currentPoint.y - this.startPoint.y);
        ctx.setLineDash([6, 4]);
        ctx.strokeStyle = previewColor;
        ctx.lineWidth = 2;
        ctx.strokeRect(x, y, w, h);
        ctx.fillStyle = previewColor + "20";
        ctx.fillRect(x, y, w, h);
        ctx.setLineDash([]);
        break;
      }
      case "arrow": {
        ctx.beginPath();
        ctx.moveTo(this.startPoint.x, this.startPoint.y);
        ctx.lineTo(currentPoint.x, currentPoint.y);
        ctx.strokeStyle = previewColor;
        ctx.lineWidth = 3;
        ctx.stroke();
        // 화살촉
        const angle = Math.atan2(
          currentPoint.y - this.startPoint.y,
          currentPoint.x - this.startPoint.x,
        );
        const headLen = 15;
        ctx.beginPath();
        ctx.moveTo(currentPoint.x, currentPoint.y);
        ctx.lineTo(
          currentPoint.x - headLen * Math.cos(angle - Math.PI / 6),
          currentPoint.y - headLen * Math.sin(angle - Math.PI / 6),
        );
        ctx.lineTo(
          currentPoint.x - headLen * Math.cos(angle + Math.PI / 6),
          currentPoint.y - headLen * Math.sin(angle + Math.PI / 6),
        );
        ctx.closePath();
        ctx.fillStyle = previewColor;
        ctx.fill();
        break;
      }
      case "highlight": {
        if (this.highlightPoints.length >= 2) {
          ctx.beginPath();
          ctx.moveTo(this.highlightPoints[0].x, this.highlightPoints[0].y);
          for (let i = 1; i < this.highlightPoints.length; i++) {
            ctx.lineTo(this.highlightPoints[i].x, this.highlightPoints[i].y);
          }
          ctx.strokeStyle = previewColor + "80";
          ctx.lineWidth = 20;
          ctx.lineCap = "round";
          ctx.lineJoin = "round";
          ctx.stroke();
        }
        break;
      }
    }

    ctx.restore();
  }

  private onAnnotationMouseUp(e: MouseEvent): void {
    if (!this.isCreatingAnnotation) return;

    const point = this.getPoint(e);
    this.createAnnotation(point);
    this.isCreatingAnnotation = false;
    this.highlightPoints = [];
  }

  private createAnnotation(endPoint: Point): void {
    const ann: Annotation = {
      id: generateId(),
      type: this.currentAnnotationType,
      number: this.nextAnnotationNumber++,
      position: { ...this.startPoint },
      bounds: { x: 0, y: 0, width: 0, height: 0 },
      feedback: "",
      createdAt: Date.now(),
    };

    switch (this.currentAnnotationType) {
      case "pin":
        ann.position = endPoint;
        ann.bounds = {
          x: endPoint.x - 14,
          y: endPoint.y - 14,
          width: 28,
          height: 28,
        };
        break;

      case "area":
        const minX = Math.min(this.startPoint.x, endPoint.x);
        const minY = Math.min(this.startPoint.y, endPoint.y);
        const w = Math.abs(endPoint.x - this.startPoint.x);
        const h = Math.abs(endPoint.y - this.startPoint.y);
        if (w < 10 || h < 10) return; // Too small
        ann.position = { x: minX, y: minY };
        ann.bounds = { x: minX, y: minY, width: w, height: h };
        ann.startPoint = { ...this.startPoint };
        ann.endPoint = { ...endPoint };
        break;

      case "arrow":
        if (distanceBetweenPoints(this.startPoint, endPoint) < 20) return; // Too short
        ann.startPoint = { ...this.startPoint };
        ann.endPoint = { ...endPoint };
        ann.position = {
          x: (this.startPoint.x + endPoint.x) / 2,
          y: (this.startPoint.y + endPoint.y) / 2,
        };
        const arrowMinX = Math.min(this.startPoint.x, endPoint.x) - 10;
        const arrowMinY = Math.min(this.startPoint.y, endPoint.y) - 10;
        const arrowMaxX = Math.max(this.startPoint.x, endPoint.x) + 10;
        const arrowMaxY = Math.max(this.startPoint.y, endPoint.y) + 10;
        ann.bounds = {
          x: arrowMinX,
          y: arrowMinY,
          width: arrowMaxX - arrowMinX,
          height: arrowMaxY - arrowMinY,
        };
        break;

      case "highlight":
        if (this.highlightPoints.length < 3) return; // Too short
        ann.points = [...this.highlightPoints];
        ann.position = { ...this.highlightPoints[0] };
        ann.bounds = this.calculatePathBounds(this.highlightPoints);
        break;
    }

    this.currentPage.annotations.push(ann);
    this.selectAnnotation(ann.id);
    this.renderAnnotations();
    this.renderFeedbackSidebar();
    this.saveState();

    // Show feedback modal for the new annotation
    this.showAnnotationFeedbackModal(ann);
  }

  private calculatePathBounds(points: Point[]): BoundingBox {
    let minX = points[0].x,
      maxX = points[0].x;
    let minY = points[0].y,
      maxY = points[0].y;

    for (const p of points) {
      minX = Math.min(minX, p.x);
      maxX = Math.max(maxX, p.x);
      minY = Math.min(minY, p.y);
      maxY = Math.max(maxY, p.y);
    }

    return {
      x: minX - 15,
      y: minY - 15,
      width: maxX - minX + 30,
      height: maxY - minY + 30,
    };
  }

  private selectAnnotation(id: string): void {
    this.selectedAnnotationId = id;
    this.renderAnnotations();
    this.renderFeedbackSidebar();
  }

  private renderAnnotations(): void {
    this.annotationRenderer.renderAll(
      this.currentPage.annotations,
      this.selectedAnnotationId,
    );
  }

  // ============================================
  // POPOVER
  // ============================================

  private showPopover(ann: Annotation, clientX: number, clientY: number): void {
    const popover = document.getElementById("feedback-popover")!;
    const textarea = document.getElementById(
      "popover-feedback",
    ) as HTMLTextAreaElement;

    textarea.value = ann.feedback;
    popover.dataset.annotationId = ann.id;

    // Position popover
    const rect = document
      .querySelector(".canvas-container")!
      .getBoundingClientRect();
    let left = clientX + 15;
    let top = clientY - 80;

    if (left + 300 > rect.right) {
      left = clientX - 315;
    }
    if (top < rect.top) top = rect.top + 10;
    if (top + 160 > rect.bottom) top = rect.bottom - 170;

    popover.style.left = `${left}px`;
    popover.style.top = `${top}px`;
    popover.classList.remove("hidden");
    textarea.focus();
  }

  private hidePopover(): void {
    this.savePopoverFeedback();
    document.getElementById("feedback-popover")!.classList.add("hidden");
  }

  private savePopoverFeedback(): void {
    const popover = document.getElementById("feedback-popover")!;
    const textarea = document.getElementById(
      "popover-feedback",
    ) as HTMLTextAreaElement;
    const annId = popover.dataset.annotationId;

    if (annId) {
      const ann = this.currentPage.annotations.find((a) => a.id === annId);
      if (ann && ann.feedback !== textarea.value) {
        ann.feedback = textarea.value;
        this.renderFeedbackSidebar();
      }
    }
  }

  // ============================================
  // TEXT MODAL
  // ============================================

  private showTextModal(point: Point): void {
    this.textPoint = point;
    const modal = document.getElementById("text-input-modal")!;
    const input = document.getElementById("text-input") as HTMLInputElement;
    modal.classList.remove("hidden");
    input.value = "";
    input.focus();
  }

  private hideTextModal(): void {
    document.getElementById("text-input-modal")!.classList.add("hidden");
  }

  private submitText(): void {
    const input = document.getElementById("text-input") as HTMLInputElement;
    const text = input.value.trim();
    if (text) {
      this.ctx.font = `${this.brushSize * 5}px sans-serif`;
      this.ctx.fillStyle = this.color;
      this.ctx.fillText(text, this.textPoint.x, this.textPoint.y);
      this.saveState();
    }
    this.hideTextModal();
  }

  // ============================================
  // ANNOTATION FEEDBACK MODAL
  // ============================================

  private currentFeedbackAnnotationId: string | null = null;

  private showAnnotationFeedbackModal(ann: Annotation): void {
    this.currentFeedbackAnnotationId = ann.id;
    const modal = document.getElementById("annotation-feedback-modal")!;
    const title = document.getElementById("annotation-modal-title")!;
    const input = document.getElementById(
      "annotation-feedback-input",
    ) as HTMLTextAreaElement;

    title.textContent = `어노테이션 #${ann.number}`;
    input.value = ann.feedback || "";
    modal.classList.remove("hidden");
    input.focus();
  }

  private hideAnnotationFeedbackModal(): void {
    document
      .getElementById("annotation-feedback-modal")!
      .classList.add("hidden");
    this.currentFeedbackAnnotationId = null;
  }

  private saveAnnotationFeedback(): void {
    const input = document.getElementById(
      "annotation-feedback-input",
    ) as HTMLTextAreaElement;
    const feedback = input.value.trim();

    if (this.currentFeedbackAnnotationId) {
      const ann = this.currentPage.annotations.find(
        (a) => a.id === this.currentFeedbackAnnotationId,
      );
      if (ann) {
        ann.feedback = feedback;
        this.renderFeedbackSidebar();
      }
    }
    this.hideAnnotationFeedbackModal();
  }

  private skipAnnotationFeedback(): void {
    this.hideAnnotationFeedbackModal();
  }

  // ============================================
  // UNDO/REDO STATE
  // ============================================

  private saveState(): void {
    const imageData = this.ctx.getImageData(
      0,
      0,
      this.canvas.width,
      this.canvas.height,
    );
    const annotations = JSON.parse(
      JSON.stringify(this.currentPage.annotations),
    );

    this.currentPage.undoStack.push({ imageData, annotations });
    this.currentPage.redoStack = [];

    // Limit undo stack to prevent memory issues (each state ~4MB for 1200x800 canvas)
    const MAX_UNDO_STATES = 15;
    while (this.currentPage.undoStack.length > MAX_UNDO_STATES) {
      this.currentPage.undoStack.shift();
    }

    this.updatePageThumbnail(this.currentPageIndex);
    this.updateActionButtonStates();
  }

  private restoreLastState(): void {
    if (this.currentPage.undoStack.length > 0) {
      const state =
        this.currentPage.undoStack[this.currentPage.undoStack.length - 1];
      this.ctx.putImageData(state.imageData, 0, 0);
    }
  }

  private undo(): void {
    if (this.currentPage.undoStack.length > 1) {
      const current = this.currentPage.undoStack.pop()!;
      this.currentPage.redoStack.push(current);
      const previous =
        this.currentPage.undoStack[this.currentPage.undoStack.length - 1];
      this.ctx.putImageData(previous.imageData, 0, 0);
      this.currentPage.annotations = JSON.parse(
        JSON.stringify(previous.annotations),
      );
      this.renderAnnotations();
      this.renderFeedbackSidebar();
      this.updatePageThumbnail(this.currentPageIndex);
      this.updateActionButtonStates();
    }
  }

  private redo(): void {
    if (this.currentPage.redoStack.length > 0) {
      const state = this.currentPage.redoStack.pop()!;
      this.currentPage.undoStack.push(state);
      this.ctx.putImageData(state.imageData, 0, 0);
      this.currentPage.annotations = JSON.parse(
        JSON.stringify(state.annotations),
      );
      this.renderAnnotations();
      this.renderFeedbackSidebar();
      this.updatePageThumbnail(this.currentPageIndex);
      this.updateActionButtonStates();
    }
  }

  private updateActionButtonStates(): void {
    const undoBtn = document.getElementById("btn-undo") as HTMLButtonElement;
    const redoBtn = document.getElementById("btn-redo") as HTMLButtonElement;

    // Undo requires more than 1 state (current state counts as 1)
    const canUndo = this.currentPage.undoStack.length > 1;
    const canRedo = this.currentPage.redoStack.length > 0;

    undoBtn.disabled = !canUndo;
    redoBtn.disabled = !canRedo;
  }

  private clear(): void {
    this.ctx.fillStyle = "#ffffff";
    this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    if (this.currentPage.backgroundImage) {
      this.drawBackgroundImage();
    }
    this.saveState();
  }

  // ============================================
  // OVERVIEW MODE (전체 페이지 조감도)
  // ============================================

  private toggleOverviewMode(): void {
    if (this.isOverviewMode) {
      this.switchToEditMode(this.currentPageIndex);
    } else {
      this.switchToOverviewMode();
    }
  }

  private switchToEditMode(index: number): void {
    this.isOverviewMode = false;
    document.getElementById("overview-container")!.classList.add("hidden");
    document.querySelector(".canvas-wrapper")!.classList.remove("hidden");
    document.getElementById("btn-back-to-overview")!.style.display = "";
    document.getElementById("btn-overview")!.classList.remove("active");
    const indicator = document.getElementById("mode-indicator");
    if (indicator) indicator.textContent = `편집 모드 - ${this.pages[index]?.name || ''}`;
    const feedbackSidebar = document.getElementById("feedback-sidebar");
    if (feedbackSidebar) feedbackSidebar.style.display = "";
    this.switchToPage(index);
  }

  private switchToOverviewMode(): void {
    this.saveCurrentPageState();
    this.isOverviewMode = true;
    document.querySelector(".canvas-wrapper")!.classList.add("hidden");
    document.getElementById("overview-container")!.classList.remove("hidden");
    document.getElementById("btn-back-to-overview")!.style.display = "none";
    document.getElementById("btn-overview")!.classList.add("active");
    const indicator = document.getElementById("mode-indicator");
    if (indicator) indicator.textContent = "전체보기 모드";
    const feedbackSidebar = document.getElementById("feedback-sidebar");
    if (feedbackSidebar) feedbackSidebar.style.display = "none";
    // 이미지 캐시 + 줌 초기화 (fitAllFrames 재계산)
    this.overviewImageCache.clear();
    this.overviewScale = 1;
    this.overviewPanX = 0;
    this.overviewPanY = 0;
    this.bindOverviewEvents();
    this.renderOverview();
  }

  private renderOverview(): void {
    const container = document.getElementById("overview-container")!;
    const oc = document.getElementById("overview-canvas") as HTMLCanvasElement;
    const notesLayer = document.getElementById("overview-notes")!;

    if (!oc || !notesLayer) return;

    // 캔버스 크기를 컨테이너에 맞춤 (DPI 보정)
    const dpr = window.devicePixelRatio || 1;
    const displayW = container.clientWidth;
    const displayH = container.clientHeight;
    oc.width = displayW * dpr;
    oc.height = displayH * dpr;
    oc.style.width = displayW + "px";
    oc.style.height = displayH + "px";

    const ctx = oc.getContext("2d")!;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, displayW, displayH);

    // 배경 채우기
    const bgColor = getComputedStyle(document.documentElement)
      .getPropertyValue("--bg-primary").trim() || "#0a0a0a";
    ctx.fillStyle = bgColor;
    ctx.fillRect(0, 0, displayW, displayH);

    // 뷰포트 변환 적용
    ctx.save();
    ctx.translate(this.overviewPanX, this.overviewPanY);
    ctx.scale(this.overviewScale, this.overviewScale);

    // 빈 상태 가이드 메시지
    if (this.pages.length === 0) {
      ctx.fillStyle = '#666';
      ctx.font = '18px system-ui';
      ctx.textAlign = 'center';
      ctx.fillText('이미지를 여기에 드래그하거나', displayW / 2, displayH / 2 - 20);
      ctx.fillText('+ 버튼으로 페이지를 추가하세요', displayW / 2, displayH / 2 + 10);
      ctx.restore();
      return; // 프레임 렌더링 스킵
    }

    const noteAreaHeight = 100; // 노트 텍스트 영역 높이

    // 각 프레임의 논리 좌표를 미리 계산 (페이지별 개별 크기)
    // 가로 나열 레이아웃: 프레임별 크기가 다르므로 같은 행에서 가장 큰 높이 기준
    const frameLayouts: Array<{ x: number; y: number; w: number; h: number }> = [];
    let cursorX = this.FRAME_PADDING;
    let cursorY = this.FRAME_PADDING;
    let rowMaxH = 0;
    let colInRow = 0;

    for (const page of this.pages) {
      const fw = page.width || this.canvas.width || 1200;
      const fh = page.height || this.canvas.height || 800;

      // 행 넘김 판단: FRAMES_PER_ROW 초과 시 다음 행
      if (colInRow >= this.FRAMES_PER_ROW && this.FRAMES_PER_ROW > 0) {
        cursorX = this.FRAME_PADDING;
        cursorY += rowMaxH + this.FRAME_GAP + noteAreaHeight;
        rowMaxH = 0;
        colInRow = 0;
      }

      frameLayouts.push({ x: cursorX, y: cursorY, w: fw, h: fh });
      cursorX += fw + this.FRAME_GAP;
      rowMaxH = Math.max(rowMaxH, fh);
      colInRow++;
    }

    // 전체 바운딩 박스 계산
    let totalW = 0;
    let totalH = 0;
    for (const fl of frameLayouts) {
      totalW = Math.max(totalW, fl.x + fl.w + this.FRAME_PADDING);
      totalH = Math.max(totalH, fl.y + fl.h + noteAreaHeight + this.FRAME_PADDING);
    }

    // 첫 렌더링 시 자동 줌 (모든 프레임이 화면에 보이도록)
    if (this.overviewScale === 1 && this.overviewPanX === 0 && this.overviewPanY === 0 && this.pages.length > 0) {
      const scaleX = displayW / totalW;
      const scaleY = displayH / totalH;
      this.overviewScale = Math.min(scaleX, scaleY, 1) * 0.9; // 90% 여백
      // 중앙 정렬
      this.overviewPanX = (displayW - totalW * this.overviewScale) / 2;
      this.overviewPanY = (displayH - totalH * this.overviewScale) / 2;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, displayW, displayH);
      ctx.fillStyle = bgColor;
      ctx.fillRect(0, 0, displayW, displayH);
      ctx.save();
      ctx.translate(this.overviewPanX, this.overviewPanY);
      ctx.scale(this.overviewScale, this.overviewScale);
    }

    // 각 페이지를 프레임으로 렌더링
    this.pages.forEach((page, i) => {
      const { x, y, w: frameWidth, h: frameHeight } = frameLayouts[i];

      // 프레임 배경 (하얀색)
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(x, y, frameWidth, frameHeight);

      // 프레임 테두리
      ctx.strokeStyle = "#2a2a2a";
      ctx.lineWidth = 1;
      ctx.strokeRect(x, y, frameWidth, frameHeight);

      // 현재 페이지 하이라이트 (파란 테두리)
      if (i === this.currentPageIndex) {
        ctx.strokeStyle = '#3b82f6';
        ctx.lineWidth = 3;
        ctx.strokeRect(x - 1, y - 1, frameWidth + 2, frameHeight + 2);
      }

      // 페이지 이미지 그리기
      this.drawOverviewFrameImage(ctx, page, i, x, y, frameWidth, frameHeight);

      // 프레임 이름 (프레임 위쪽)
      ctx.fillStyle = "#999";
      ctx.font = "12px system-ui, -apple-system, sans-serif";
      ctx.textAlign = "left";
      ctx.fillText(page.name, x, y - 6);

      // 어노테이션 수 뱃지
      if (page.annotations.length > 0) {
        const badgeText = String(page.annotations.length);
        const badgeW = Math.max(28, ctx.measureText(badgeText).width + 16);
        const badgeX = x + frameWidth - badgeW;
        const badgeY = y - 12;
        const badgeH = 16;
        const badgeR = 8;

        // 둥근 사각형 뱃지
        ctx.fillStyle = "#3b82f6";
        ctx.beginPath();
        ctx.moveTo(badgeX + badgeR, badgeY);
        ctx.lineTo(badgeX + badgeW - badgeR, badgeY);
        ctx.arcTo(badgeX + badgeW, badgeY, badgeX + badgeW, badgeY + badgeR, badgeR);
        ctx.lineTo(badgeX + badgeW, badgeY + badgeH - badgeR);
        ctx.arcTo(badgeX + badgeW, badgeY + badgeH, badgeX + badgeW - badgeR, badgeY + badgeH, badgeR);
        ctx.lineTo(badgeX + badgeR, badgeY + badgeH);
        ctx.arcTo(badgeX, badgeY + badgeH, badgeX, badgeY + badgeH - badgeR, badgeR);
        ctx.lineTo(badgeX, badgeY + badgeR);
        ctx.arcTo(badgeX, badgeY, badgeX + badgeR, badgeY, badgeR);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = "#fff";
        ctx.font = "10px system-ui, -apple-system, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(badgeText, badgeX + badgeW / 2, badgeY + 12);
        ctx.textAlign = "left";
      }

      // 프레임 간 화살표 (다음 프레임과 같은 행이면)
      if (i < this.pages.length - 1) {
        const nextLayout = frameLayouts[i + 1];
        // 같은 행인지 확인 (y 좌표가 동일)
        if (nextLayout.y === y) {
          const ax1 = x + frameWidth + 5;
          const ay = y + frameHeight / 2;
          const ax2 = nextLayout.x - 5;
          ctx.beginPath();
          ctx.moveTo(ax1, ay);
          ctx.lineTo(ax2, ay);
          ctx.strokeStyle = "#3b82f6";
          ctx.lineWidth = 2;
          ctx.stroke();

          // 화살촉
          ctx.beginPath();
          ctx.moveTo(ax2, ay);
          ctx.lineTo(ax2 - 6, ay - 4);
          ctx.lineTo(ax2 - 6, ay + 4);
          ctx.closePath();
          ctx.fillStyle = "#3b82f6";
          ctx.fill();
        }
      }
    });

    ctx.restore();

    // HTML overlay: 수정 노트 텍스트박스 + iframe
    notesLayer.innerHTML = "";
    this.pages.forEach((page, i) => {
      const { x, y, w: frameWidth, h: frameHeight } = frameLayouts[i];
      const noteY = y + frameHeight + 4;

      // 논리 좌표 -> 화면 좌표 변환
      const screenX = x * this.overviewScale + this.overviewPanX;
      const screenY = noteY * this.overviewScale + this.overviewPanY;
      const screenW = frameWidth * this.overviewScale;

      // iframe 오버레이 (page.url이 있는 경우)
      if (page.url) {
        const iframeScreenY = y * this.overviewScale + this.overviewPanY;
        const scale = screenW / frameWidth;
        const iframeWrapper = document.createElement("div");
        iframeWrapper.className = "overview-iframe-wrapper";
        iframeWrapper.style.position = "absolute";
        iframeWrapper.style.left = screenX + "px";
        iframeWrapper.style.top = iframeScreenY + "px";
        iframeWrapper.style.width = screenW + "px";
        iframeWrapper.style.height = (frameHeight * scale) + "px";
        iframeWrapper.style.overflow = "hidden";

        const iframe = document.createElement("iframe");
        iframe.src = page.url;
        iframe.style.width = frameWidth + "px";
        iframe.style.height = frameHeight + "px";
        iframe.style.transform = `scale(${scale})`;
        iframe.style.transformOrigin = "0 0";
        iframe.style.border = "none";
        iframe.setAttribute("sandbox", "allow-scripts allow-same-origin");

        iframeWrapper.appendChild(iframe);
        notesLayer.appendChild(iframeWrapper);
      }

      const ta = document.createElement("textarea");
      ta.className = "overview-note-box";
      ta.placeholder = "수정 내용을 입력하세요...";
      ta.value = this.pageNotes.get(page.id) || "";
      ta.style.left = screenX + "px";
      ta.style.top = screenY + "px";
      ta.style.width = screenW + "px";
      // 고정 12px — HTML overlay이므로 Canvas transform과 무관
      ta.style.fontSize = '12px';
      ta.addEventListener("input", () => {
        this.pageNotes.set(page.id, ta.value);
      });
      notesLayer.appendChild(ta);
    });

    // frameLayouts를 인스턴스에 저장 (더블클릭 히트 테스트용)
    this._frameLayouts = frameLayouts;

    // 줌 레벨 인디케이터 업데이트
    const zoomEl = document.getElementById('overview-zoom-level');
    if (zoomEl) zoomEl.textContent = Math.round(this.overviewScale * 100) + '%';
  }

  // Overview 프레임에 페이지 이미지를 그리는 헬퍼
  private drawOverviewFrameImage(
    ctx: CanvasRenderingContext2D,
    page: Page,
    index: number,
    x: number, y: number,
    w: number, h: number,
  ): void {
    // 현재 편집 중인 페이지: 메인 캔버스에서 직접 가져옴
    if (index === this.currentPageIndex) {
      try {
        ctx.drawImage(this.canvas, x, y, w, h);
        return;
      } catch { /* 무시 */ }
    }

    // 이미지 캐시 확인
    const cacheKey = `${page.id}_${page.undoStack.length}`;
    const cached = this.overviewImageCache.get(cacheKey);
    if (cached && cached.complete) {
      try {
        ctx.drawImage(cached, x, y, w, h);
        return;
      } catch { /* 무시 */ }
    }

    // undoStack에 ImageData가 있으면 임시 캔버스로 변환
    if (page.undoStack.length > 0) {
      const state = page.undoStack[page.undoStack.length - 1];
      const tempCanvas = document.createElement("canvas");
      tempCanvas.width = state.imageData.width;
      tempCanvas.height = state.imageData.height;
      tempCanvas.getContext("2d")!.putImageData(state.imageData, 0, 0);
      ctx.drawImage(tempCanvas, x, y, w, h);

      // 캐시에 저장 (다음 렌더에서 빠르게)
      const img = new Image();
      img.src = tempCanvas.toDataURL();
      this.overviewImageCache.set(cacheKey, img);
      return;
    }

    // backgroundImage가 있으면 직접 그리기
    if (page.backgroundImage) {
      try {
        ctx.drawImage(page.backgroundImage, x, y, w, h);
        return;
      } catch { /* 무시 */ }
    }

    // 비어있는 페이지 표시
    ctx.fillStyle = "#ccc";
    ctx.font = "14px system-ui, -apple-system, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("(비어 있음)", x + w / 2, y + h / 2);
    ctx.textAlign = "left";
  }

  // Overview 캔버스 이벤트 바인딩 (줌, 팬, 더블클릭)
  private bindOverviewEvents(): void {
    if (this.overviewEventsBound) return;
    this.overviewEventsBound = true;

    const oc = document.getElementById("overview-canvas") as HTMLCanvasElement;
    if (!oc) return;

    // 줌 (마우스 휠)
    oc.addEventListener("wheel", (e) => {
      e.preventDefault();
      const zoomFactor = e.deltaY > 0 ? 0.9 : 1.1;
      const oldScale = this.overviewScale;
      this.overviewScale *= zoomFactor;
      this.overviewScale = Math.max(0.2, Math.min(3, this.overviewScale));

      // 마우스 포인터 위치를 중심으로 줌
      const rect = oc.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      const scaleChange = this.overviewScale / oldScale;
      this.overviewPanX = mx - (mx - this.overviewPanX) * scaleChange;
      this.overviewPanY = my - (my - this.overviewPanY) * scaleChange;

      this.renderOverview();
    }, { passive: false });

    // 팬 (드래그)
    oc.addEventListener("mousedown", (e) => {
      if (e.button === 0) {
        this.isDraggingOverview = true;
        this.lastMouseX = e.clientX;
        this.lastMouseY = e.clientY;
      }
    });
    oc.addEventListener("mousemove", (e) => {
      if (this.isDraggingOverview) {
        this.overviewPanX += e.clientX - this.lastMouseX;
        this.overviewPanY += e.clientY - this.lastMouseY;
        this.lastMouseX = e.clientX;
        this.lastMouseY = e.clientY;
        this.renderOverview();
      }
    });
    oc.addEventListener("mouseup", () => {
      this.isDraggingOverview = false;
    });
    oc.addEventListener("mouseleave", () => {
      this.isDraggingOverview = false;
    });

    // 드래그 앤 드롭 (이미지 파일)
    const container = document.getElementById("overview-container")!;
    container.addEventListener("dragover", (e) => {
      e.preventDefault();
      e.dataTransfer!.dropEffect = "copy";
    });
    container.addEventListener("drop", (e) => {
      e.preventDefault();
      const files = e.dataTransfer?.files;
      if (files) {
        for (const file of Array.from(files)) {
          if (file.type.startsWith("image/")) {
            this.createPageFromImage(file);
          }
        }
        // overview 갱신
        if (this.isOverviewMode) {
          this.overviewImageCache.clear();
          this.overviewScale = 1;
          this.overviewPanX = 0;
          this.overviewPanY = 0;
          this.renderOverview();
        }
      }
    });

    // 더블클릭 -> 편집 모드로 전환 (캐시된 프레임 레이아웃 사용)
    oc.addEventListener("dblclick", (e) => {
      const rect = oc.getBoundingClientRect();
      // 화면 좌표 -> 논리 좌표 변환
      const mx = (e.clientX - rect.left - this.overviewPanX) / this.overviewScale;
      const my = (e.clientY - rect.top - this.overviewPanY) / this.overviewScale;

      for (let i = 0; i < this._frameLayouts.length; i++) {
        const { x: fx, y: fy, w: fw, h: fh } = this._frameLayouts[i];
        if (mx >= fx && mx <= fx + fw && my >= fy && my <= fy + fh) {
          this.switchToEditMode(i);
          return;
        }
      }
    });
  }

  // ============================================
  // DESIGN TEMPLATE (디자인 템플릿으로 페이지 생성)
  // ============================================

  private createPageFromTemplate(key: string): void {
    const template = TEMPLATES[key];
    if (!template) return;

    document.getElementById("add-page-menu")!.classList.add("hidden");
    this.saveCurrentPageState();

    const page = this.createPage(`${template.name} ${this.pages.length + 1}`);
    // 템플릿 크기를 페이지에 저장
    page.width = template.width;
    page.height = template.height;
    this.pages.push(page);

    // 새 페이지로 전환 후 캔버스 크기를 템플릿에 맞게 조정
    this.currentPageIndex = this.pages.length - 1;
    this.selectedAnnotationId = null;
    this.hidePopover();

    // 캔버스 크기 변경
    this.canvas.width = template.width;
    this.canvas.height = template.height;
    this.annotationCanvas.width = template.width;
    this.annotationCanvas.height = template.height;

    // 흰색 배경 채우기
    this.ctx.fillStyle = "#ffffff";
    this.ctx.fillRect(0, 0, template.width, template.height);
    this.ctx.lineCap = "round";
    this.ctx.lineJoin = "round";

    // 템플릿 가이드 라인 그리기
    this.drawTemplateGuide(key, template.width, template.height);

    this.saveState();
    this.zoomFit();
    this.renderPageSidebar();
    this.renderFeedbackSidebar();
  }

  private drawTemplateGuide(key: string, width: number, height: number): void {
    // 경량 가이드 라인 (연한 회색 점선)
    this.ctx.strokeStyle = "#e0e0e0";
    this.ctx.lineWidth = 1;
    this.ctx.setLineDash([8, 4]);

    if (key === "web") {
      // 헤더/콘텐츠/푸터 구분선
      this.ctx.beginPath();
      this.ctx.moveTo(0, 80);
      this.ctx.lineTo(width, 80);
      this.ctx.moveTo(0, height - 60);
      this.ctx.lineTo(width, height - 60);
      this.ctx.stroke();
    } else if (key === "mobile") {
      // 상단바/콘텐츠/하단바
      this.ctx.beginPath();
      this.ctx.moveTo(0, 44);
      this.ctx.lineTo(width, 44);
      this.ctx.moveTo(0, height - 50);
      this.ctx.lineTo(width, height - 50);
      this.ctx.stroke();
    } else if (key === "ecommerce") {
      // 상품 이미지/상세 구분선
      this.ctx.beginPath();
      this.ctx.moveTo(0, 750);
      this.ctx.lineTo(width, 750);
      this.ctx.moveTo(0, 1500);
      this.ctx.lineTo(width, 1500);
      this.ctx.stroke();
    }

    this.ctx.setLineDash([]);

    // 템플릿 이름 워터마크 (아주 연하게)
    this.ctx.fillStyle = "#f0f0f0";
    this.ctx.font = "14px sans-serif";
    this.ctx.textAlign = "right";
    this.ctx.fillText(`${TEMPLATES[key].name} (${width}x${height})`, width - 10, height - 10);
    this.ctx.textAlign = "left";
  }

  // ============================================
  // PAGE MANAGEMENT
  // ============================================

  private showAddPageMenu(): void {
    const menu = document.getElementById("add-page-menu")!;
    menu.classList.toggle("hidden");
  }

  private addBlankPage(): void {
    document.getElementById("add-page-menu")!.classList.add("hidden");
    this.saveCurrentPageState();

    const page = this.createPage(`페이지 ${this.pages.length + 1}`);
    this.pages.push(page);
    this.switchToPage(this.pages.length - 1);
  }

  private onPageImageImport(e: Event): void {
    document.getElementById("add-page-menu")!.classList.add("hidden");
    const files = (e.target as HTMLInputElement).files;
    if (files) {
      for (const file of Array.from(files)) {
        this.createPageFromImage(file);
      }
    }
    (e.target as HTMLInputElement).value = "";
  }

  private createPageFromImage(file: File): void {
    const reader = new FileReader();
    reader.onload = (e) => {
      const dataUrl = e.target?.result as string;
      this.createPageFromDataUrl(dataUrl, file.name || `페이지 ${this.pages.length + 1}`);
    };
    reader.readAsDataURL(file);
  }

  // dataUrl로 직접 페이지 생성 (preload 및 일반 import 공용)
  private createPageFromDataUrl(dataUrl: string, name: string): void {
    const img = new Image();
    img.onload = () => {
      this.saveCurrentPageState();
      const page = this.createPage(name);
      page.backgroundImage = img;
      // 이미지 원본 크기를 페이지에 저장
      page.width = img.naturalWidth || img.width;
      page.height = img.naturalHeight || img.height;
      this.pages.push(page);
      this.renderPageSidebar();
      this.switchToPage(this.pages.length - 1);
    };
    img.src = dataUrl;
  }

  // 서버에서 전달된 preload 이미지/URL을 자동 로드
  private async loadPreloadImages(): Promise<void> {
    try {
      const res = await fetch("/api/context");
      const ctx = await res.json();

      // preloadImages 처리 (이미지 파일)
      if (ctx.preloadImages && Array.isArray(ctx.preloadImages) && ctx.preloadImages.length > 0) {
        for (const imgPath of ctx.preloadImages) {
          try {
            const imgRes = await fetch(`/api/preload-image?path=${encodeURIComponent(imgPath)}`);
            if (imgRes.ok) {
              const { dataUrl, name } = await imgRes.json();
              this.createPageFromDataUrl(dataUrl, name || `캡처 ${this.pages.length + 1}`);
            }
          } catch {
            // 개별 이미지 로드 실패 시 스킵
          }
        }
      }

      // preloadUrls 처리 (iframe으로 렌더링할 외부 URL)
      if (ctx.preloadUrls && Array.isArray(ctx.preloadUrls)) {
        for (const url of ctx.preloadUrls) {
          try {
            const hostname = new URL(url).hostname || url;
            const page = this.createPage(hostname);
            page.url = url;
            page.width = 1440;  // 기본 데스크톱 뷰포트
            page.height = 900;
            this.pages.push(page);
            this.renderPageSidebar();
          } catch {
            // 잘못된 URL 스킵
          }
        }
      }

      // 버전 정보 로드
      if (ctx.versions && typeof ctx.versions === 'object') {
        this.versions = ctx.versions;
        this.currentVersion = ctx.currentVersion || '';
        this.renderVersionBar();
      }
    } catch {
      // preload 실패 시 무시 (수동 업로드로 폴백)
    }
  }

  // 버전 바 렌더링 (2개 이상 버전이 있을 때만 표시)
  private renderVersionBar(): void {
    const bar = document.getElementById('version-bar');
    if (!bar) return;

    if (!this.versions || Object.keys(this.versions).length < 2) {
      bar.classList.add('hidden');
      return;
    }

    bar.classList.remove('hidden');
    bar.innerHTML = '';

    const versionKeys = Object.keys(this.versions).sort();
    for (const v of versionKeys) {
      const btn = document.createElement('button');
      btn.className = 'version-btn' + (v === this.currentVersion ? ' active' : '');
      btn.textContent = v;
      btn.addEventListener('click', () => this.switchVersion(v));
      bar.appendChild(btn);
    }
  }

  // 버전 전환: 해당 버전 디렉토리의 이미지로 페이지 교체
  private async switchVersion(version: string): Promise<void> {
    this.currentVersion = version;
    this.renderVersionBar();

    const dirPath = this.versions[version];
    if (!dirPath) return;

    // 각 페이지의 이미지를 해당 버전 디렉토리에서 로드하여 교체
    for (let i = 0; i < this.pages.length; i++) {
      const page = this.pages[i];
      // 버전 디렉토리 경로 + 페이지 이름으로 이미지 파일 조합
      const separator = dirPath.endsWith('/') ? '' : '/';
      const versionImagePath = dirPath + separator + page.name;
      try {
        const res = await fetch('/api/preload-image?path=' + encodeURIComponent(versionImagePath));
        if (res.ok) {
          const { dataUrl } = await res.json();
          const img = new Image();
          img.onload = () => {
            page.backgroundImage = img;
            this.overviewImageCache.delete(page.id);
            // 마지막 페이지 처리 완료 후 전체 뷰 갱신
            if (i === this.pages.length - 1) {
              this.renderOverview();
            }
          };
          img.src = dataUrl;
        }
      } catch {
        // 개별 버전 이미지 로드 실패 시 스킵
      }
    }
  }

  private saveCurrentPageState(): void {
    if (this.currentPage.undoStack.length > 0) {
      const state =
        this.currentPage.undoStack[this.currentPage.undoStack.length - 1];
      this.currentPage.imageData = state.imageData;
    }
  }

  private switchToPage(index: number): void {
    if (index < 0 || index >= this.pages.length) return;

    this.saveCurrentPageState();
    this.currentPageIndex = index;
    this.selectedAnnotationId = null;
    this.hidePopover();

    // 페이지별 캔버스 크기 복원 + 뷰포트 맞춤
    const page = this.currentPage;
    if (page.width && page.height) {
      this.canvas.width = page.width;
      this.canvas.height = page.height;
      this.annotationCanvas.width = page.width;
      this.annotationCanvas.height = page.height;
      this.ctx.lineCap = "round";
      this.ctx.lineJoin = "round";

      // 뷰포트에 맞게 CSS 크기 조절 (전체 페이지가 보이도록)
      const container = document.querySelector(".canvas-container") as HTMLElement;
      if (container) {
        const cw = container.clientWidth - 32;
        const ch = container.clientHeight - 32;
        const scale = Math.min(cw / page.width, ch / page.height, 1);
        const cssW = Math.round(page.width * scale);
        const cssH = Math.round(page.height * scale);
        this.canvas.style.width = cssW + "px";
        this.canvas.style.height = cssH + "px";
        this.annotationCanvas.style.width = cssW + "px";
        this.annotationCanvas.style.height = cssH + "px";
      }
    }

    // Restore page state
    if (page.undoStack.length > 0) {
      const state = page.undoStack[page.undoStack.length - 1];
      this.ctx.putImageData(state.imageData, 0, 0);
    } else {
      this.ctx.fillStyle = "#ffffff";
      this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
      if (page.backgroundImage) {
        this.drawBackgroundImage();
      }
      this.saveState();
    }

    // Restore annotation numbers - handle empty array case
    if (page.annotations.length === 0) {
      this.nextAnnotationNumber = 1;
    } else {
      this.nextAnnotationNumber =
        Math.max(...page.annotations.map((a) => a.number)) + 1;
    }

    this.renderAnnotations();
    this.renderPageSidebar();
    this.renderFeedbackSidebar();
  }

  private deletePage(index: number): void {
    if (this.pages.length <= 1) return; // Can't delete last page

    this.pages.splice(index, 1);
    if (this.currentPageIndex >= this.pages.length) {
      this.currentPageIndex = this.pages.length - 1;
    }
    this.switchToPage(this.currentPageIndex);
  }

  private renamePage(index: number): void {
    const page = this.pages[index];
    const newName = prompt("페이지 이름을 입력하세요:", page.name);
    if (newName && newName.trim()) {
      page.name = newName.trim();
      this.renderPageSidebar();
    }
  }

  // ============================================
  // SIDEBAR RENDERING
  // ============================================

  private renderPageSidebar(): void {
    const list = document.getElementById("page-list")!;
    list.innerHTML = "";

    this.pages.forEach((page, index) => {
      const item = document.createElement("div");
      item.className = `page-item ${index === this.currentPageIndex ? "active" : ""}`;
      item.dataset.pageIndex = String(index);

      item.innerHTML = `
        <div class="page-thumbnail">
          <canvas class="thumbnail-canvas" width="120" height="80"></canvas>
        </div>
        <div class="page-info">
          <span class="page-name">${escapeHtml(page.name)}</span>
          <div class="page-actions">
            <button class="page-action-btn rename-btn" title="이름 변경">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7"/>
                <path d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z"/>
              </svg>
            </button>
            ${
              this.pages.length > 1
                ? `
            <button class="page-action-btn delete-btn" title="삭제">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <polyline points="3 6 5 6 21 6"/>
                <path d="M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2"/>
              </svg>
            </button>
            `
                : ""
            }
          </div>
        </div>
      `;

      // Click to select page
      item.addEventListener("click", (e) => {
        if (!(e.target as HTMLElement).closest(".page-action-btn")) {
          this.switchToPage(index);
        }
      });

      // Rename button
      item.querySelector(".rename-btn")?.addEventListener("click", (e) => {
        e.stopPropagation();
        this.renamePage(index);
      });

      // Delete button
      item.querySelector(".delete-btn")?.addEventListener("click", (e) => {
        e.stopPropagation();
        if (confirm(`"${page.name}"을(를) 삭제하시겠습니까?`)) {
          this.deletePage(index);
        }
      });

      list.appendChild(item);
      this.updatePageThumbnail(index);
    });
  }

  private updatePageThumbnail(index: number): void {
    const item = document.querySelector(`[data-page-index="${index}"]`);
    if (!item) return;

    const thumbnailCanvas = item.querySelector(
      ".thumbnail-canvas",
    ) as HTMLCanvasElement;
    const tctx = thumbnailCanvas.getContext("2d")!;

    // Draw scaled version of page
    const page = this.pages[index];
    if (page.undoStack.length > 0) {
      const state = page.undoStack[page.undoStack.length - 1];
      const tempCanvas = document.createElement("canvas");
      tempCanvas.width = this.canvas.width;
      tempCanvas.height = this.canvas.height;
      tempCanvas.getContext("2d")!.putImageData(state.imageData, 0, 0);

      tctx.fillStyle = "#fff";
      tctx.fillRect(0, 0, 120, 80);
      tctx.drawImage(tempCanvas, 0, 0, 120, 80);
    } else {
      tctx.fillStyle = "#fff";
      tctx.fillRect(0, 0, 120, 80);
    }
  }

  private renderFeedbackSidebar(): void {
    const list = document.getElementById("annotations-list")!;
    const empty = document.getElementById("empty-annotations");
    const annotations = this.currentPage.annotations;

    // Remove existing annotation items (but preserve empty state element)
    list.querySelectorAll(".annotation-item").forEach((el) => el.remove());

    if (annotations.length === 0) {
      if (empty) empty.style.display = "flex";
      return;
    }

    if (empty) empty.style.display = "none";

    annotations.forEach((ann) => {
      const item = document.createElement("div");
      item.className = `annotation-item ${ann.id === this.selectedAnnotationId ? "selected" : ""}`;
      item.dataset.annotationId = ann.id;

      const typeLabels: Record<string, string> = {
        pin: "핀",
        area: "영역",
        arrow: "화살표",
        highlight: "강조",
      };
      const typeLabel = typeLabels[ann.type] ?? "알 수 없음";

      item.innerHTML = `
        <div class="annotation-header">
          <span class="annotation-number" title="클릭하여 캔버스에서 강조">#${escapeHtml(String(ann.number))}</span>
          <span class="annotation-type">${escapeHtml(typeLabel)}</span>
          <button class="annotation-delete-btn" title="어노테이션 삭제" aria-label="어노테이션 삭제">×</button>
        </div>
        <textarea class="feedback-input" placeholder="Claude에게 전달할 피드백을 입력하세요..." aria-label="어노테이션 ${ann.number} 피드백">${escapeHtml(ann.feedback)}</textarea>
      `;

      // Click to select
      item.addEventListener("click", () => {
        this.selectAnnotation(ann.id);
      });

      // Focus on canvas
      item
        .querySelector(".annotation-number")
        ?.addEventListener("click", (e) => {
          e.stopPropagation();
          this.focusOnAnnotation(ann);
        });

      // Delete
      item
        .querySelector(".annotation-delete-btn")
        ?.addEventListener("click", (e) => {
          e.stopPropagation();
          // Confirm before deleting if annotation has feedback
          const hasContent = ann.feedback && ann.feedback.trim().length > 0;
          const message = hasContent
            ? `피드백이 있는 어노테이션 #${ann.number}을(를) 삭제하시겠습니까? 되돌릴 수 없습니다.`
            : `어노테이션 #${ann.number}을(를) 삭제하시겠습니까?`;
          if (confirm(message)) {
            this.deleteAnnotation(ann.id);
          }
        });

      // Feedback input
      const textarea = item.querySelector(
        ".feedback-input",
      ) as HTMLTextAreaElement;
      textarea.addEventListener("input", () => {
        ann.feedback = textarea.value;
      });
      textarea.addEventListener("focus", () => {
        this.selectAnnotation(ann.id);
      });

      list.appendChild(item);
    });
  }

  private focusOnAnnotation(ann: Annotation): void {
    // Cancel any existing flash animation
    if (this.flashTimeoutId !== null) {
      clearTimeout(this.flashTimeoutId);
      this.flashTimeoutId = null;
    }

    const ctx = this.annotationCanvas.getContext("2d");
    if (!ctx) return;

    const originalAlpha = ctx.globalAlpha;
    const annotationId = ann.id;

    let flashes = 0;
    const flash = () => {
      // Check if annotation still exists
      if (!this.currentPage.annotations.some((a) => a.id === annotationId)) {
        ctx.globalAlpha = originalAlpha;
        this.renderAnnotations();
        this.flashTimeoutId = null;
        return;
      }

      ctx.globalAlpha = flashes % 2 === 0 ? 0.5 : 1;
      this.renderAnnotations();
      flashes++;
      if (flashes < 4) {
        this.flashTimeoutId = window.setTimeout(flash, 150);
      } else {
        ctx.globalAlpha = originalAlpha;
        this.renderAnnotations();
        this.flashTimeoutId = null;
      }
    };
    flash();
  }

  private deleteAnnotation(id: string): void {
    const index = this.currentPage.annotations.findIndex((a) => a.id === id);
    if (index !== -1) {
      this.currentPage.annotations.splice(index, 1);
      if (this.selectedAnnotationId === id) {
        this.selectedAnnotationId = null;
      }
      this.renderAnnotations();
      this.renderFeedbackSidebar();
      this.saveState();
    }
  }

  // ============================================
  // FILE HANDLING
  // ============================================

  private onFileImport(e: Event): void {
    const file = (e.target as HTMLInputElement).files?.[0];
    if (file) {
      this.loadImage(file);
    }
  }

  private onPaste(e: ClipboardEvent): void {
    // Don't intercept paste when typing in input fields
    if (
      e.target instanceof HTMLInputElement ||
      e.target instanceof HTMLTextAreaElement
    ) {
      return;
    }

    const items = e.clipboardData?.items;
    if (!items) return;

    for (const item of items) {
      if (item.type.startsWith("image/")) {
        e.preventDefault();
        const file = item.getAsFile();
        if (file) {
          this.pasteImage(file);
        }
        return;
      }
      if (item.type === "text/plain") {
        e.preventDefault();
        item.getAsString((text) => {
          this.pasteText(text);
        });
        return;
      }
    }
  }

  private pasteImage(file: File): void {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        // Draw at center of canvas, scaled to fit if too large
        const maxWidth = this.canvas.width * 0.8;
        const maxHeight = this.canvas.height * 0.8;
        const scale = Math.min(maxWidth / img.width, maxHeight / img.height, 1);
        const width = img.width * scale;
        const height = img.height * scale;
        const x = (this.canvas.width - width) / 2;
        const y = (this.canvas.height - height) / 2;

        this.ctx.drawImage(img, x, y, width, height);
        this.saveState();
      };
      img.src = e.target?.result as string;
    };
    reader.readAsDataURL(file);
  }

  private pasteText(text: string): void {
    const trimmed = text.trim();
    if (!trimmed) return;

    // Draw at center of canvas
    this.ctx.font = `${this.brushSize * 5}px sans-serif`;
    this.ctx.fillStyle = this.color;

    // Calculate text position (centered)
    const metrics = this.ctx.measureText(trimmed);
    const x = (this.canvas.width - metrics.width) / 2;
    const y = this.canvas.height / 2;

    this.ctx.fillText(trimmed, x, y);
    this.saveState();
  }

  private loadImage(file: File): void {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        this.currentPage.backgroundImage = img;
        this.clear();
      };
      img.src = e.target?.result as string;
    };
    reader.readAsDataURL(file);
  }

  private drawBackgroundImage(): void {
    const img = this.currentPage.backgroundImage;
    if (!img) return;

    const scale = Math.min(
      this.canvas.width / img.width,
      this.canvas.height / img.height,
      1,
    );
    const width = img.width * scale;
    const height = img.height * scale;
    const x = (this.canvas.width - width) / 2;
    const y = (this.canvas.height - height) / 2;

    this.ctx.drawImage(img, x, y, width, height);
  }

  // ============================================
  // KEYBOARD SHORTCUTS
  // ============================================

  private onKeyDown(e: KeyboardEvent): void {
    const isTyping =
      e.target instanceof HTMLInputElement ||
      e.target instanceof HTMLTextAreaElement;

    // Always allow Escape to close modals / 전체보기 복귀
    if (e.key === "Escape") {
      this.hideTextModal();
      this.hideAnnotationFeedbackModal();
      this.hidePopover();
      this.selectedAnnotationId = null;
      this.renderAnnotations();
      // 편집 모드에서 ESC -> 전체보기로 돌아가기
      if (!this.isOverviewMode) {
        this.switchToOverviewMode();
      }
      return;
    }

    // Block all other shortcuts when typing in text fields
    if (isTyping) {
      return;
    }

    // Ctrl/Cmd shortcuts (undo, redo, zoom)
    if (e.ctrlKey || e.metaKey) {
      if (e.key === "z") {
        e.preventDefault();
        if (e.shiftKey) {
          this.redo();
        } else {
          this.undo();
        }
      } else if (e.key === "y") {
        e.preventDefault();
        this.redo();
      } else if (e.key === "=" || e.key === "+") {
        e.preventDefault();
        this.zoomIn();
      } else if (e.key === "-") {
        e.preventDefault();
        this.zoomOut();
      } else if (e.key === "0") {
        e.preventDefault();
        this.zoomReset();
      }
      return;
    }

    // Space for panning (only when not typing)
    if (e.key === " " && !this.spaceHeld) {
      e.preventDefault();
      this.spaceHeld = true;
      if (this.canvasWrapper) {
        this.canvasWrapper.style.cursor = "grab";
      }
      return;
    }

    // Delete selected annotation
    if (e.key === "Delete" || e.key === "Backspace") {
      if (this.selectedAnnotationId) {
        this.deleteAnnotation(this.selectedAnnotationId);
      }
      return;
    }

    // Note: Tool shortcuts (P, R, C, A, T, E, M, 1-4) removed
    // to prevent interference when typing. Use toolbar buttons instead.
  }

  private onKeyUp(e: KeyboardEvent): void {
    if (e.key === " ") {
      this.spaceHeld = false;
      if (this.canvasWrapper && !this.isPanning) {
        this.canvasWrapper.style.cursor = "";
      }
    }
  }

  private onWheel(e: WheelEvent): void {
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      const delta = e.deltaY > 0 ? -this.scaleStep : this.scaleStep;
      this.setZoom(this.scale + delta);
    }
  }

  private handleResize(): void {
    const imageData = this.ctx.getImageData(
      0,
      0,
      this.canvas.width,
      this.canvas.height,
    );
    this.initCanvas();
    this.ctx.putImageData(imageData, 0, 0);
    this.renderAnnotations();
  }

  // ============================================
  // SERVER COMMUNICATION
  // ============================================

  private showError(message: string): void {
    // Clear any pending timeout
    if (this.errorToastTimeout !== null) {
      clearTimeout(this.errorToastTimeout);
      this.errorToastTimeout = null;
    }

    const existing = document.getElementById("error-toast");
    if (existing) existing.remove();

    const toast = document.createElement("div");
    toast.id = "error-toast";
    toast.className = "error-toast";
    toast.setAttribute("role", "alert");
    toast.innerHTML = `
      <span class="error-message">${escapeHtml(message)}</span>
      <button class="error-dismiss">&times;</button>
    `;

    toast.querySelector(".error-dismiss")!.addEventListener("click", () => {
      if (this.errorToastTimeout !== null) {
        clearTimeout(this.errorToastTimeout);
        this.errorToastTimeout = null;
      }
      toast.remove();
    });

    document.body.appendChild(toast);
    this.errorToastTimeout = window.setTimeout(() => {
      toast.remove();
      this.errorToastTimeout = null;
    }, 5000);
  }

  private async sendToServer(): Promise<void> {
    const sendBtn = document.getElementById("btn-send") as HTMLButtonElement;
    const originalText = sendBtn.textContent;

    sendBtn.disabled = true;
    sendBtn.textContent = "전송 중...";

    const globalNotes = (
      document.getElementById("notes") as HTMLTextAreaElement
    ).value;

    // Collect all pages
    const pages: PageSubmitData[] = this.pages.map((page, index) => {
      // Get the image for this page
      let imageData: string;
      if (index === this.currentPageIndex) {
        imageData = this.canvas.toDataURL("image/png");
      } else if (page.undoStack.length > 0) {
        const state = page.undoStack[page.undoStack.length - 1];
        const tempCanvas = document.createElement("canvas");
        tempCanvas.width = this.canvas.width;
        tempCanvas.height = this.canvas.height;
        tempCanvas.getContext("2d")!.putImageData(state.imageData, 0, 0);
        imageData = tempCanvas.toDataURL("image/png");
      } else {
        imageData = "";
      }

      return {
        id: page.id,
        name: page.name,
        image: imageData,
        width: page.width || this.canvas.width,
        height: page.height || this.canvas.height,
        annotations: page.annotations.map((ann) => ({
          id: ann.id,
          type: ann.type,
          number: ann.number,
          bounds: ann.bounds,
          feedback: ann.feedback,
        })),
      };
    });

    const payload = {
      action: "submit",
      pages,
      globalNotes,
      pageNotes: Object.fromEntries(this.pageNotes),
      flow: this.pages.map((p, i) =>
        i < this.pages.length - 1
          ? { from: p.id, to: this.pages[i + 1].id, label: "" }
          : null
      ).filter(Boolean),
    };

    try {
      const response = await fetch("/api/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (response.ok) {
        window.close();
      } else {
        this.showError("전송 실패. 다시 시도해 주세요.");
      }
    } catch (err) {
      console.error("Failed to send:", err);
      this.showError("네트워크 오류. 연결 상태를 확인해 주세요.");
    } finally {
      sendBtn.disabled = false;
      sendBtn.textContent = originalText || "Claude에게 전송";
    }
  }

  private async cancel(): Promise<void> {
    try {
      await fetch("/api/cancel", { method: "POST" });
      window.close();
    } catch (err) {
      console.error("Failed to cancel:", err);
    }
  }
}

// Initialize
new ShowMeCanvas();
