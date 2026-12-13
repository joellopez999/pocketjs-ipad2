#include "pocket_qjs_program.h"
#include "contact_latch.h"
static PocketQjsProgram *g_program;
/* The svc transport's state, for the acceptance record: "absent" on builds
 * without the network channel, else discover / connecting / hello / up /
 * up-usb / backoff (svcwire.c). */
#ifdef POCKET_SVC_WIRE
#include "svcwire.h"
#define POCKET_SVC_STATE_NAME() svcwire_state_name()
#else
#define POCKET_SVC_STATE_NAME() "absent"
#endif

#include <fcntl.h>
#include <stddef.h>
#include <stdint.h>
#include <stdio.h>
#include <sys/stat.h>
#include <sys/time.h>
#include <time.h>
#include <unistd.h>
/* FORK ipad2-ios9 (Fase 5): API C de QuickJS y extensión nativa para el puente HTTP(S). */
#include "quickjs.h"
#include "pocket_native_extension.h"
/* FORK ipad2-ios9 (N4d): secciones con desplazamiento ASLR y comprobación previa del guest. */
#include "pocket_spec.h"
#include "arranque.h"
#if defined(POCKETJS_HOST_ABI) && POCKETJS_HOST_ABI != POCKET_BINDING_GENERATION
#error "POCKETJS_HOST_ABI must match POCKET_BINDING_GENERATION"
#endif

/*
 * UIKit host for PocketJS on iPad 2 (iPad2,1-iPad2,4), iOS 9.3.5.
 *
 * Fork of programs/ipodtouch4/host.c at pocketjs fddc5f38696bfc835ec75f6a4d151d5dcf97783e
 * (nativo/ipad2-ios9/host.c.patch is the exact difference). Changes:
 *   - the package runtime admits only 1024x768 logical at density 1;
 *   - the window gets a portrait-only root view controller, which iOS 9
 *     requires of an app linked against SDK 9.x at the end of launch;
 *   - status texts name this device and surface;
 *   - FORK ipad2-ios9 (Fase 4l): the content follows the device between the
 *     TWO landscape orientations (180-degree turn), never portrait. UIKit
 *     still never rotates the interface; the host swaps the content view's
 *     quarter-turn transform (follow_landscape_orientation).
 * Touch mapping, GL ES 1.1 setup and the guest tick are unchanged.
 *
 * This translation unit intentionally contains no Objective-C metadata.  The
 * delegate and view classes are registered at runtime so ld-classic never has
 * to parse modern Objective-C sections produced by the current Clang.
 */

typedef void *id;
typedef void *Class;
typedef void *SEL;
typedef signed char BOOL;
typedef void *CGContextRef;

typedef struct {
  float x;
  float y;
} CGPoint;

typedef struct {
  float width;
  float height;
} CGSize;

typedef struct {
  CGPoint origin;
  CGSize size;
} CGRect;

typedef struct {
  float a;
  float b;
  float c;
  float d;
  float tx;
  float ty;
} CGAffineTransform;

typedef enum {
  POCKET_STATE_STARTING = 0,
  POCKET_STATE_RUNNING = 1,
  POCKET_STATE_FAILED = 2,
  POCKET_STATE_TERMINATED = 3
} PocketState;

#define YES ((BOOL)1)
#define NO ((BOOL)0)
#ifdef POCKET_PACKAGE_RUNTIME
/*
 * One executable for every game. The executable has no __pocket_js or
 * __pocket_pak section; the bundle carries the game as app.pocket, and
 * load_bundle_package (main, before UIApplicationMain) takes the surface from
 * the plan inside it. Until then the window is the panel's portrait 768x1024 at
 * density 1, so a package that cannot be read still gets its message drawn.
 */
#include <stdlib.h>
#include <string.h>
#include "pocket_native_program.h"
#include "pocket_spec.h"
#ifndef POCKETJS_TARGET_ID
#error "POCKETJS_TARGET_ID names the package variant this runtime admits"
#endif
#ifndef POCKETJS_HOST_ABI
#error "POCKETJS_HOST_ABI names the package variant this runtime admits"
#elif POCKETJS_HOST_ABI != POCKET_BINDING_GENERATION
#error "POCKETJS_HOST_ABI must match POCKET_BINDING_GENERATION"
#endif
static int g_package_width = 768;
static int g_package_height = 1024;
static int g_package_density = 1;
#define POCKET_LOGICAL_WIDTH g_package_width
#define POCKET_LOGICAL_HEIGHT g_package_height
#define POCKET_RASTER_DENSITY g_package_density
#endif
#ifndef POCKET_LOGICAL_WIDTH
#error "POCKET_LOGICAL_WIDTH must come from the verified ResolvedBuildPlan"
#endif
#ifndef POCKET_LOGICAL_HEIGHT
#error "POCKET_LOGICAL_HEIGHT must come from the verified ResolvedBuildPlan"
#endif
#ifndef POCKET_RASTER_DENSITY
#define POCKET_RASTER_DENSITY 1
#endif
#define POCKET_STATUS_CAPACITY 512
#define POCKET_STATUS_COLUMNS 42
#define POCKET_STATUS_LINES 5
#define POCKET_STATUS_HEARTBEAT_FRAMES 60UL
/*
 * Touch this file and the next GL frame is read back with glReadPixels and
 * written next to it, then the request is cleared. It exists so device output
 * can be compared against the reference core's render pixel by pixel, instead
 * of against somebody's description of what the screen looked like.
 */
#ifndef POCKET_BUILD_ID
#define POCKET_BUILD_ID "unknown"
#endif

#define POCKET_CG_TEXT_ENCODING_MAC_ROMAN 1

extern Class objc_getClass(const char *name);
extern Class objc_allocateClassPair(Class superclass, const char *name, size_t extra_bytes);
extern void objc_registerClassPair(Class cls);
/* For a class pair this returns the metaclass, where class methods live. */
extern Class object_getClass(id object);
extern BOOL class_addMethod(Class cls, SEL name, void (*implementation)(void), const char *types);
extern SEL sel_registerName(const char *name);
extern void *objc_msgSend(void);
extern void *objc_msgSend_stret(void);

extern int UIApplicationMain(int argc, char **argv, id principal_class_name, id delegate_class_name);
/*
 * FORK ipad2-ios9 (N4d): getsectdata() devuelve la dirección del archivo sin el desplazamiento de ASLR; con
 * -pie eso apunta a otro sitio de la imagen. _mh_execute_header lo define el enlazador para el ejecutable
 * y dyld lo desplaza: arranque.h parte de él.
 */
extern const uint8_t _mh_execute_header[];
extern void *dlsym(void *handle, const char *symbol);

extern void CGContextSetRGBFillColor(
  CGContextRef context,
  float red,
  float green,
  float blue,
  float alpha
);
extern void CGContextFillRect(CGContextRef context, CGRect rect);
extern void CGContextSelectFont(CGContextRef context, const char *name, float size, int encoding);
extern void CGContextSetTextMatrix(CGContextRef context, CGAffineTransform transform);
extern void CGContextSetTextDrawingMode(CGContextRef context, int mode);
extern void CGContextShowTextAtPoint(
  CGContextRef context,
  float x,
  float y,
  const char *text,
  size_t length
);
extern void glReadPixels(
  int32_t x,
  int32_t y,
  int32_t width,
  int32_t height,
  uint32_t format,
  uint32_t type,
  void *pixels
);
extern void glFinish(void);
extern void *malloc(size_t size);
extern void free(void *pointer);

static id g_window;
static id g_root_controller;
static id g_root_container;
static id g_view;
static id g_timer;
static CGRect g_content_frame;
static PocketState g_state = POCKET_STATE_STARTING;
static char g_status_message[POCKET_STATUS_CAPACITY];
/* FORK ipad2-ios9 (N4d): etapa del arranque y medidas que acompañan al error en pocketjs.status. */
static const char *g_boot_stage = "launch";
static unsigned long g_image_slide;
static unsigned long g_js_bytes;
static unsigned long g_pak_bytes;
static id g_error_view;

static int32_t g_drawable_width;
static int32_t g_drawable_height;

/*
 * Touch contacts, one slot per finger, mirroring the modern host's slot table
 * (platforms/apple/uikit/PocketSurfaceView.m). The slot index is the wire
 * contact id; a released slot stays latched until it has been delivered in at
 * least one guest frame, so a sub-frame tap still produces a down/up pair;
 * and the bounds hit is resolved once at the down edge and carried for the
 * contact's lifetime. `touch` stores the UITouch pointer purely as an
 * identity key while the finger is down — it is never messaged.
 */
#define POCKET_TOUCH_SLOT_COUNT 8

typedef struct {
  id touch;
  int live;
  int ending;
  int was_sent;
  int x;
  int y;
} PocketTouchSlot;

static PocketTouchSlot g_touch_slots[POCKET_TOUCH_SLOT_COUNT];
static PocketContactLatch g_contacts;
static int g_touch_max_contacts;
static unsigned long g_uikit_touch_events;
/* Most recent contact position and hit, kept for the acceptance record. */
static int g_touch_x;
static int g_touch_y;
static int g_last_touch_hit;
static int g_touch_awaiting_completion;
/* Record whether presentation and the display link have started. */
static const char *g_renderer = "none";
static const char *g_clock = "none";
/* Mean microseconds per stage since the previous record, from gettimeofday. */
static unsigned long g_frame_us_total;
static unsigned long g_present_us_total;
static unsigned long g_submit_us_total;
static unsigned long g_timed_frames;
static unsigned long g_frame_us_mean;
static unsigned long g_present_us_mean;
static unsigned long g_submit_us_mean;

static unsigned long g_guest_frames;
static unsigned long g_touch_sequences;
static unsigned long g_completed_touch_sequences;
static unsigned long g_status_heartbeat;
static unsigned long g_last_record_attempt_frame;
/*
 * Raw counters for the delivered frame rate, rather than a rate computed here.
 * Differencing two fetched records gave +/-4 fps of uncertainty, because the
 * record is only written every heartbeat and its timestamp has one-second
 * resolution. These two fields make the window exact: fps is
 * window_frames * 1e6 / window_us, measured entirely on the device.
 */

static unsigned long g_window_start_us;
static unsigned long g_window_start_frame;
static unsigned long g_window_frames;
static unsigned long g_window_us;
static unsigned long g_observed_action_sequence;
/* FORK ipad2-ios9 (N4g): ciclo de vida. iOS mata a la app (EXC_BAD_ACCESS en 0x1 dentro de
 * libGPUSupportMercury) si envía trabajo OpenGL ES fuera del primer plano. Al perderlo se pausa el
 * CADisplayLink, se termina el trabajo GL y pocket_tick no hace nada hasta volver. */
static int g_foreground = 1;
static unsigned long g_lifecycle_pauses;
/* FORK ipad2-ios9 (Fase 4l): giro de 180 grados entre las dos orientaciones horizontales. */
static id g_orientation_device;
static int g_device_orientation = 3; /* UIDeviceOrientationLandscapeLeft: el transform de arranque */
static unsigned long g_orientation_turns;
/* FORK ipad2-ios9 (Fase 5): estado y contadores del puente HTTP para el status. Sin URL, cuerpo ni token. */
static const char *g_http_state = "absent";
static unsigned long g_http_ok;
static unsigned long g_http_failures;
static unsigned long g_http_rejected;
static int g_http_last_status;
static unsigned long g_http_last_bytes;
static long g_http_last_attempt;
static long g_http_last_success;
/* FORK ipad2-ios9 (Fase 5 calendarios reales): resultado de la última petición terminada (0 ninguna,
 * 1 ok, 2 error) para «http=pendiente|ok|error», y estado de la caché en disco del guest. */
static int g_http_last_result;
static const char *g_cache_state = "sin-archivo";
static unsigned long g_cache_bytes;

static int touch_live_count(void) {
  int count = 0;
  int index;
  for (index = 0; index < POCKET_TOUCH_SLOT_COUNT; index += 1) {
    if (g_touch_slots[index].live) count += 1;
  }
  return count;
}

static size_t cstring_length(const char *text) {
  size_t length = 0;
  if (text == NULL) {
    return 0;
  }
  while (text[length] != '\0') {
    length += 1;
  }
  return length;
}

static void copy_status_message(const char *message) {
  size_t index = 0;
  const char *source = message;
  if (source == NULL || source[0] == '\0') {
    source = "Unknown PocketJS runtime error";
  }
  while (source[index] != '\0' && index + 1 < sizeof(g_status_message)) {
    g_status_message[index] = source[index];
    index += 1;
  }
  g_status_message[index] = '\0';
}

/* Microseconds on a clock that exists in this libc; only used for deltas. */
static unsigned long now_us(void) {
  struct timeval now;
  if (gettimeofday(&now, NULL) != 0) return 0;
  return (unsigned long)now.tv_sec * 1000000UL + (unsigned long)now.tv_usec;
}

/* Best-effort, device-local proof fetched through the scoped USB SSH helper. */
/* FORK ipad2-ios9 (Fase 5 calendarios reales): «http=» del status. Sin configuración válida, el estado de la
 * configuración (absent, sin-config, config-invalida); con ella, el resultado de la última petición. */
static const char *http_status_name(void) {
  if (g_http_state[0] != 'p') return g_http_state;
  return g_http_last_result == 1 ? "ok" : g_http_last_result == 2 ? "error" : "pendiente";
}

/* HH:MM (hora local del iPad) del último 200; vacío si aún no hay. */
static const char *http_last_sync_text(void) {
  static char text[8];
  struct tm local;
  time_t when = (time_t)g_http_last_success;
  text[0] = '\0';
  if (g_http_last_success <= 0 || localtime_r(&when, &local) == NULL) return text;
  (void)strftime(text, sizeof text, "%H:%M", &local);
  return text;
}

static void write_acceptance_record(void) {
  char record[2048];
  const char *last_sync = http_last_sync_text(); /* FORK ipad2-ios9 (Fase 5 calendarios reales) */
  unsigned long next_heartbeat = g_status_heartbeat + 1;
  time_t written_at = time(NULL);
  const char *state = g_state == POCKET_STATE_RUNNING
    ? "running"
    : g_state == POCKET_STATE_FAILED
      ? "failed"
      : g_state == POCKET_STATE_TERMINATED ? "terminated" : "starting";
  int length = snprintf(
    record,
    sizeof(record),
    "schema=3\nbuild_id=%s\nstate=%s\npid=%ld\nwritten_at=%ld\nheartbeat=%lu\n"
    "boot_stage=%s\nimage_slide=0x%lx\njs_bytes=%lu\npak_bytes=%lu\nerror_view=%s\n"
    "guest_frames=%lu\ntouch_sequences=%lu\ncompleted_touch_sequences=%lu\n"
    "touch_max_contacts=%d\nuikit_touch_events=%lu\n"
    "touch_down=%d\nlast_touch_x=%d\nlast_touch_y=%d\nlast_touch_hit=%d\n"
    "action_name=%s\naction_value=%d\naction_sequence=%lu\n"
    "renderer=%s\nclock=%s\nraster_density=%d\ndrawable_width=%ld\ndrawable_height=%ld\n"
    "frame_us=%lu\nsubmit_us=%lu\npresent_us=%lu\n"
    "window_frames=%lu\nwindow_us=%lu\n"
    "lifecycle=%s\nlifecycle_pauses=%lu\n"
    "http=%s\nhttp_ok=%lu\nhttp_fallos=%lu\nhttp_rechazadas=%lu\nhttp_ultimo_status=%d\n"
    "http_ultimo_bytes=%lu\nhttp_ultimo_intento=%ld\nhttp_ultimo_exito=%ld\n"
    "http_ultima_sync=%s\ncache_disco=%s\ncache_disco_bytes=%lu\n"
    "orientation=%d\norientation_turns=%lu\n"
    "svc=%s\nerror=%s\n",
    POCKET_BUILD_ID,
    state,
    (long)getpid(),
    (long)written_at,
    next_heartbeat,
    g_boot_stage,
    g_image_slide,
    g_js_bytes,
    g_pak_bytes,
    g_error_view != NULL ? "shown" : "none",
    g_guest_frames,
    g_touch_sequences,
    g_completed_touch_sequences,
    g_touch_max_contacts, g_uikit_touch_events,
    touch_live_count(),
    g_touch_x,
    g_touch_y,
    g_last_touch_hit,
    pocket_qjs_program_action_name(g_program),
    pocket_qjs_program_action_value(g_program),
    pocket_qjs_program_action_sequence(g_program),
    g_renderer,
    g_clock,
    POCKET_RASTER_DENSITY,
    (long)g_drawable_width,
    (long)g_drawable_height,
    g_frame_us_mean,
    g_submit_us_mean,
    g_present_us_mean,
    g_window_frames,
    g_window_us,
    g_foreground ? "active" : "paused",
    g_lifecycle_pauses,
    http_status_name(),
    g_http_ok,
    g_http_failures,
    g_http_rejected,
    g_http_last_status,
    g_http_last_bytes,
    g_http_last_attempt,
    g_http_last_success,
    last_sync,
    g_cache_state,
    g_cache_bytes,
    g_device_orientation,
    g_orientation_turns,
    POCKET_SVC_STATE_NAME(),
    g_state == POCKET_STATE_FAILED ? g_status_message : ""
  );
  g_last_record_attempt_frame = g_guest_frames;
  if (length <= 0) return;
  if ((size_t)length >= sizeof(record)) length = (int)sizeof(record) - 1;

  int descriptor = open(POCKET_ACCEPTANCE_TEMP, O_WRONLY | O_CREAT | O_TRUNC, 0644);
  if (descriptor < 0) return;
  size_t written = 0;
  while (written < (size_t)length) {
    ssize_t count = write(descriptor, record + written, (size_t)length - written);
    if (count <= 0) break;
    written += (size_t)count;
  }
  (void)close(descriptor);
  if (written == (size_t)length) {
    if (rename(POCKET_ACCEPTANCE_TEMP, POCKET_ACCEPTANCE_PATH) == 0) {
      g_status_heartbeat = next_heartbeat;
    }
  }
}

static id send_id(id receiver, const char *selector) {
  return ((id (*)(id, SEL))objc_msgSend)(receiver, sel_registerName(selector));
}

static id send_id_rect(id receiver, const char *selector, CGRect rect) {
  return ((id (*)(id, SEL, CGRect))objc_msgSend)(receiver, sel_registerName(selector), rect);
}

static id send_id_object(id receiver, const char *selector, id value) {
  return ((id (*)(id, SEL, id))objc_msgSend)(receiver, sel_registerName(selector), value);
}

static BOOL send_bool_selector(id receiver, const char *selector, SEL value) {
  return ((BOOL (*)(id, SEL, SEL))objc_msgSend)(
    receiver,
    sel_registerName(selector),
    value
  );
}

static BOOL responds_to(id receiver, const char *selector) {
  if (receiver == NULL) {
    return NO;
  }
  return send_bool_selector(
    receiver,
    "respondsToSelector:",
    sel_registerName(selector)
  );
}

static void send_void(id receiver, const char *selector) {
  ((void (*)(id, SEL))objc_msgSend)(receiver, sel_registerName(selector));
}

static void send_void_object(id receiver, const char *selector, id value) {
  ((void (*)(id, SEL, id))objc_msgSend)(receiver, sel_registerName(selector), value);
}

static void send_void_bool(id receiver, const char *selector, BOOL value) {
  ((void (*)(id, SEL, BOOL))objc_msgSend)(receiver, sel_registerName(selector), value);
}

static void send_void_float(id receiver, const char *selector, float value) {
  ((void (*)(id, SEL, float))objc_msgSend)(receiver, sel_registerName(selector), value);
}

static float send_float(id receiver, const char *selector) {
  return ((float (*)(id, SEL))objc_msgSend)(receiver, sel_registerName(selector));
}

static long send_long(id receiver, const char *selector) {
  return ((long (*)(id, SEL))objc_msgSend)(receiver, sel_registerName(selector));
}

static CGRect send_rect(id receiver, const char *selector) {
  CGRect result;
  ((void (*)(CGRect *, id, SEL))objc_msgSend_stret)(
    &result,
    receiver,
    sel_registerName(selector)
  );
  return result;
}

static CGPoint send_point_object(id receiver, const char *selector, id value) {
  CGPoint result;
  ((void (*)(CGPoint *, id, SEL, id))objc_msgSend_stret)(
    &result,
    receiver,
    sel_registerName(selector),
    value
  );
  return result;
}

static CGContextRef current_graphics_context(void) {
  typedef CGContextRef (*CurrentContextFunction)(void);
  static CurrentContextFunction function;
  static int resolved;

  if (!resolved) {
    void *handle = (void *)(intptr_t)-2; /* Darwin RTLD_DEFAULT. */
    function = (CurrentContextFunction)dlsym(handle, "UIGraphicsGetCurrentContext");
    resolved = 1;
  }
  return function == NULL ? NULL : function();
}

static void draw_text_bytes(
  CGContextRef context,
  float x,
  float y,
  const char *text,
  size_t length,
  float size
) {
  CGAffineTransform upright_text = {1.0f, 0.0f, 0.0f, -1.0f, 0.0f, 0.0f};
  CGContextSelectFont(context, "Helvetica", size, POCKET_CG_TEXT_ENCODING_MAC_ROMAN);
  CGContextSetTextMatrix(context, upright_text);
  CGContextSetTextDrawingMode(context, 0);
  CGContextShowTextAtPoint(context, x, y, text, length);
}

static void draw_text(CGContextRef context, float x, float y, const char *text, float size) {
  draw_text_bytes(context, x, y, text, cstring_length(text), size);
}

static void draw_wrapped_status(CGContextRef context, float x, float y, const char *text) {
  size_t offset = 0;
  int line = 0;

  while (text != NULL && text[offset] != '\0' && line < POCKET_STATUS_LINES) {
    size_t remaining = cstring_length(text + offset);
    size_t count = remaining;
    size_t candidate;

    if (count > POCKET_STATUS_COLUMNS) {
      count = POCKET_STATUS_COLUMNS;
      candidate = count;
      while (candidate > 0 && text[offset + candidate] != ' ') {
        candidate -= 1;
      }
      if (candidate > 0) {
        count = candidate;
      }
    }

    draw_text_bytes(context, x, y - (float)(line * 18), text + offset, count, 13.0f);
    offset += count;
    while (text[offset] == ' ') {
      offset += 1;
    }
    line += 1;
  }
}

static void draw_status(CGContextRef context, CGRect bounds) {
  CGRect fill = bounds;
  if (fill.size.width <= 0.0f || fill.size.height <= 0.0f) {
    fill.origin.x = 0.0f;
    fill.origin.y = 0.0f;
    fill.size.width = (float)POCKET_LOGICAL_WIDTH;
    fill.size.height = (float)POCKET_LOGICAL_HEIGHT;
  }

  if (g_state == POCKET_STATE_FAILED) {
    CGContextSetRGBFillColor(context, 0.12f, 0.02f, 0.04f, 1.0f);
  } else {
    CGContextSetRGBFillColor(context, 0.015f, 0.035f, 0.075f, 1.0f);
  }
  CGContextFillRect(context, fill);

  CGContextSetRGBFillColor(context, 0.25f, 0.85f, 1.0f, 1.0f);
  draw_text(context, 18.0f, fill.size.height - 42.0f, "POCKETJS / IPAD 2 / IOS 9", 18.0f);

  if (g_state == POCKET_STATE_FAILED) {
    CGContextSetRGBFillColor(context, 1.0f, 0.45f, 0.38f, 1.0f);
    draw_text(context, 18.0f, fill.size.height - 82.0f, "Runtime stopped", 24.0f);
    CGContextSetRGBFillColor(context, 1.0f, 0.82f, 0.78f, 1.0f);
    draw_wrapped_status(context, 18.0f, fill.size.height - 116.0f, g_status_message);
  } else {
    CGContextSetRGBFillColor(context, 0.9f, 0.95f, 1.0f, 1.0f);
    draw_text(context, 18.0f, fill.size.height - 82.0f, "Starting embedded demo...", 20.0f);
    CGContextSetRGBFillColor(context, 0.52f, 0.68f, 0.82f, 1.0f);
    draw_text(context, 18.0f, fill.size.height - 112.0f, "JS + PAK / 1024x768 / 60 Hz", 13.0f);
  }
}

static void stop_timer(void) {
  if (g_timer != NULL) {
    send_void(g_timer, "invalidate");
    g_timer = NULL;
  }
}

static void show_error_view(void);

static void fail_runtime(const char *message) {
  copy_status_message(message);
  g_state = POCKET_STATE_FAILED;
  stop_timer();
  pocket_qjs_program_destroy(g_program);
  g_program = NULL;
  g_drawable_width = 0;
  g_drawable_height = 0;
  if (g_view != NULL) {
    send_void(g_view, "setNeedsDisplay");
    /*
     * FORK ipad2-ios9 (N4d): con una CAEAGLLayer, drawRect: de g_view no se ve y la pantalla queda
     * negra. Encima va una vista con CALayer normal que dibuja el mismo draw_status.
     */
    show_error_view();
  }
  write_acceptance_record();
}

static void logical_touch_point(CGPoint point, int *out_x, int *out_y) {
  float local_x = point.x;
  float local_y = point.y;
  float view_width = g_content_frame.size.width;
  float view_height = g_content_frame.size.height;
  int logical_width = POCKET_LOGICAL_WIDTH;
  int logical_height = POCKET_LOGICAL_HEIGHT;
  int x;
  int y;

  if (view_width <= 0.0f) {
    view_width = (float)logical_width;
  }
  if (view_height <= 0.0f) {
    view_height = (float)logical_height;
  }

  x = (int)(local_x * (float)logical_width / view_width);
  y = (int)(local_y * (float)logical_height / view_height);
  if (x < 0) {
    x = 0;
  } else if (x >= logical_width) {
    x = logical_width - 1;
  }
  if (y < 0) {
    y = 0;
  } else if (y >= logical_height) {
    y = logical_height - 1;
  }
  *out_x = x;
  *out_y = y;
}

/* OpenGL ES 1.1 presentation with OES framebuffer entry points. */
#define POCKET_GL_FRAMEBUFFER_OES 0x8d40u
#define POCKET_GL_RENDERBUFFER_OES 0x8d41u
#define POCKET_GL_COLOR_ATTACHMENT0_OES 0x8ce0u
#define POCKET_GL_FRAMEBUFFER_COMPLETE_OES 0x8cd5u
#define POCKET_GL_RENDERBUFFER_WIDTH_OES 0x8d42u
#define POCKET_GL_RENDERBUFFER_HEIGHT_OES 0x8d43u

typedef void (*GlGenObjects)(int32_t count, uint32_t *names);
typedef void (*GlBindObject)(uint32_t target, uint32_t name);
typedef void (*GlFramebufferRenderbuffer)(
  uint32_t target,
  uint32_t attachment,
  uint32_t renderbuffer_target,
  uint32_t renderbuffer
);
typedef void (*GlGetRenderbufferParameteriv)(
  uint32_t target,
  uint32_t parameter,
  int32_t *value
);
typedef uint32_t (*GlCheckFramebufferStatus)(uint32_t target);
typedef void (*GlReadPixels)(
  int32_t x,
  int32_t y,
  int32_t width,
  int32_t height,
  uint32_t format,
  uint32_t type,
  void *pixels
);
typedef void (*GlDeleteObjects)(int32_t count, const uint32_t *names);

static id g_gl_context;
static uint32_t g_gl_framebuffer;
static uint32_t g_gl_renderbuffer;
static uint32_t g_gl_depthbuffer;
static int g_gl_ready;
static int32_t g_gl_width;
static int32_t g_gl_height;

static GlGenObjects gl_gen_framebuffers;
static GlBindObject gl_bind_framebuffer;
static GlGenObjects gl_gen_renderbuffers;
static GlBindObject gl_bind_renderbuffer;
static GlFramebufferRenderbuffer gl_framebuffer_renderbuffer;
static GlGetRenderbufferParameteriv gl_get_renderbuffer_parameteriv;
static GlCheckFramebufferStatus gl_check_framebuffer_status;
static GlDeleteObjects gl_delete_framebuffers;
static GlDeleteObjects gl_delete_renderbuffers;
static void (*gl_renderbuffer_storage)(uint32_t, uint32_t, int32_t, int32_t);

static BOOL send_bool_uint_object(
  id receiver,
  const char *selector,
  uint32_t target,
  id drawable
) {
  return ((BOOL (*)(id, SEL, uint32_t, id))objc_msgSend)(
    receiver,
    sel_registerName(selector),
    target,
    drawable
  );
}

static BOOL send_bool_uint(id receiver, const char *selector, uint32_t target) {
  return ((BOOL (*)(id, SEL, uint32_t))objc_msgSend)(
    receiver,
    sel_registerName(selector),
    target
  );
}

static unsigned long send_ulong(id receiver, const char *selector) {
  return ((unsigned long (*)(id, SEL))objc_msgSend)(receiver, sel_registerName(selector));
}

static id send_id_ulong(id receiver, const char *selector, unsigned long value) {
  return ((id (*)(id, SEL, unsigned long))objc_msgSend)(
    receiver,
    sel_registerName(selector),
    value
  );
}

static id send_id_int(id receiver, const char *selector, int value) {
  return ((id (*)(id, SEL, int))objc_msgSend)(
    receiver,
    sel_registerName(selector),
    value
  );
}

static BOOL send_bool_class_object(Class cls, const char *selector, id value) {
  return ((BOOL (*)(Class, SEL, id))objc_msgSend)(
    cls,
    sel_registerName(selector),
    value
  );
}


#ifdef POCKET_PACKAGE_RUNTIME
static PocketNativePackage g_package;
static uint8_t *g_package_bytes;
static char g_package_error[192] = "app.pocket was not read";

/*
 * Read app.pocket beside the executable, admit the variant this program's
 * profile facts satisfy (footer hash included), and take the surface from its plan:
 * 1024x768 logical at density 1, the only surface ipad2-ios9-dev admits.
 * Every failure leaves one line in g_package_error for the screen and the
 * acceptance record.
 */
static void load_bundle_package(const char *executable) {
  char path[1024];
  const char *slash = executable == NULL ? NULL : strrchr(executable, '/');
  FILE *file;
  long size;
  int32_t result;

  if (slash == NULL || (size_t)(slash - executable) + sizeof "/app.pocket" > sizeof path) {
    snprintf(g_package_error, sizeof g_package_error, "the app bundle could not be located");
    return;
  }
  snprintf(path, sizeof path, "%.*s/app.pocket", (int)(slash - executable), executable);
  file = fopen(path, "rb");
  if (file == NULL) {
    snprintf(g_package_error, sizeof g_package_error, "this app carries no game: app.pocket is missing");
    return;
  }
  size = fseek(file, 0, SEEK_END) == 0 ? ftell(file) : -1;
  if (size <= 0 || size > 64L * 1024L * 1024L || fseek(file, 0, SEEK_SET) != 0) {
    fclose(file);
    snprintf(g_package_error, sizeof g_package_error, "app.pocket has an unusable size (%ld bytes)", size);
    return;
  }
  g_package_bytes = malloc((size_t)size);
  if (g_package_bytes == NULL || fread(g_package_bytes, 1, (size_t)size, file) != (size_t)size) {
    fclose(file);
    snprintf(g_package_error, sizeof g_package_error, "app.pocket could not be read (%ld bytes)", size);
    return;
  }
  fclose(file);
  result = pocket_native_package_open(
    g_package_bytes,
    (size_t)size,
    pocket_profile.facts,
    POCKETJS_HOST_ABI,
    pocket_profile.profile_hash,
    &g_package
  );
  if (result != 0) {
    snprintf(
      g_package_error,
      sizeof g_package_error,
      "app.pocket is not a %s ABI %d game (error %d)",
      POCKETJS_TARGET_ID,
      POCKETJS_HOST_ABI,
      (int)result
    );
    return;
  }
  if (g_package.raster_density != 1 ||
      g_package.view_width != 1024 || g_package.view_height != 768) {
    snprintf(
      g_package_error,
      sizeof g_package_error,
      "the game's plan asks for %ux%u at density %u; this panel is 1024x768 at 1",
      (unsigned)g_package.view_width,
      (unsigned)g_package.view_height,
      (unsigned)g_package.raster_density
    );
    return;
  }
  if ((g_package.features & POCKET_NATIVE_PACKAGE_COMPANIONS) != 0) {
    snprintf(g_package_error, sizeof g_package_error, "the game needs companion services, which this runtime does not carry");
    return;
  }
  g_package_width = (int)g_package.view_width;
  g_package_height = (int)g_package.view_height;
  g_package_density = (int)g_package.raster_density;
  g_package_error[0] = '\0';
}
#endif

static Class pocket_layer_class(id self, SEL command) {
  (void)self;
  (void)command;
#ifdef POCKET_PACKAGE_RUNTIME
  /* A rejected package displays its admission error through drawRect:. */
  if (g_package_error[0]) return objc_getClass("CALayer");
#endif
  return objc_getClass("CAEAGLLayer");
}

static int resolve_gl_extension(void) {
  void *handle = (void *)(intptr_t)-2; /* Darwin RTLD_DEFAULT. */
  gl_gen_framebuffers = (GlGenObjects)dlsym(handle, "glGenFramebuffersOES");
  gl_bind_framebuffer = (GlBindObject)dlsym(handle, "glBindFramebufferOES");
  gl_gen_renderbuffers = (GlGenObjects)dlsym(handle, "glGenRenderbuffersOES");
  gl_bind_renderbuffer = (GlBindObject)dlsym(handle, "glBindRenderbufferOES");
  gl_framebuffer_renderbuffer =
    (GlFramebufferRenderbuffer)dlsym(handle, "glFramebufferRenderbufferOES");
  gl_get_renderbuffer_parameteriv =
    (GlGetRenderbufferParameteriv)dlsym(handle, "glGetRenderbufferParameterivOES");
  gl_check_framebuffer_status =
    (GlCheckFramebufferStatus)dlsym(handle, "glCheckFramebufferStatusOES");
  gl_delete_framebuffers = (GlDeleteObjects)dlsym(handle, "glDeleteFramebuffersOES");
  gl_delete_renderbuffers = (GlDeleteObjects)dlsym(handle, "glDeleteRenderbuffersOES");
  gl_renderbuffer_storage = (void (*)(uint32_t,uint32_t,int32_t,int32_t))dlsym(handle, "glRenderbufferStorageOES");
  return gl_gen_framebuffers != NULL && gl_bind_framebuffer != NULL &&
    gl_gen_renderbuffers != NULL && gl_bind_renderbuffer != NULL &&
    gl_framebuffer_renderbuffer != NULL && gl_get_renderbuffer_parameteriv != NULL &&
    gl_check_framebuffer_status != NULL && gl_delete_framebuffers != NULL &&
    gl_delete_renderbuffers != NULL;
}

static void teardown_gl(void) {
  if (g_gl_context != NULL) {
    Class eagl = objc_getClass("EAGLContext");
    if (eagl != NULL) {
      send_bool_class_object(eagl, "setCurrentContext:", g_gl_context);
    }
  }
  /* The core's textures belong to this context, so release them while it is
   * still current — and only if it ever got as far as owning any. */
  if (g_gl_ready) {
    pocket_qjs_program_gl_shutdown(g_program);
  }
  if (g_gl_framebuffer != 0 && gl_delete_framebuffers != NULL) {
    gl_delete_framebuffers(1, &g_gl_framebuffer);
    g_gl_framebuffer = 0;
  }
  if (g_gl_renderbuffer != 0 && gl_delete_renderbuffers != NULL) {
    gl_delete_renderbuffers(1, &g_gl_renderbuffer);
    g_gl_renderbuffer = 0;
  }
  if (g_gl_depthbuffer != 0 && gl_delete_renderbuffers != NULL) {
    gl_delete_renderbuffers(1, &g_gl_depthbuffer);
    g_gl_depthbuffer = 0;
  }
  g_gl_ready = 0;
  g_gl_context = NULL;
  g_gl_width = 0;
  g_gl_height = 0;
  g_drawable_width = 0;
  g_drawable_height = 0;
}

/* The guest requires an EAGL drawable; setup failure stops the program. */
static int setup_gl(id view) {
  Class eagl = objc_getClass("EAGLContext");
  id layer;
  int32_t status;
  if (eagl == NULL || objc_getClass("CAEAGLLayer") == NULL) return 0;
  if (!resolve_gl_extension()) return 0;

  layer = send_id(view, "layer");
  if (layer == NULL || !responds_to(layer, "setOpaque:")) return 0;
  /* An opaque layer lets the window server skip blending the whole screen. */
  send_void_bool(layer, "setOpaque:", YES);

  g_gl_context = send_id_int(send_id((id)eagl, "alloc"), "initWithAPI:", 1);
  if (g_gl_context == NULL) return 0;
  if (!send_bool_class_object(eagl, "setCurrentContext:", g_gl_context)) {
    g_gl_context = NULL;
    return 0;
  }

  gl_gen_framebuffers(1, &g_gl_framebuffer);
  gl_bind_framebuffer(POCKET_GL_FRAMEBUFFER_OES, g_gl_framebuffer);
  gl_gen_renderbuffers(1, &g_gl_renderbuffer);
  gl_bind_renderbuffer(POCKET_GL_RENDERBUFFER_OES, g_gl_renderbuffer);
  if (g_gl_framebuffer == 0 || g_gl_renderbuffer == 0) {
    teardown_gl();
    return 0;
  }
  if (!send_bool_uint_object(
    g_gl_context,
    "renderbufferStorage:fromDrawable:",
    POCKET_GL_RENDERBUFFER_OES,
    layer
  )) {
    teardown_gl();
    return 0;
  }
  gl_framebuffer_renderbuffer(
    POCKET_GL_FRAMEBUFFER_OES,
    POCKET_GL_COLOR_ATTACHMENT0_OES,
    POCKET_GL_RENDERBUFFER_OES,
    g_gl_renderbuffer
  );
  status = (int32_t)gl_check_framebuffer_status(POCKET_GL_FRAMEBUFFER_OES);
  if ((uint32_t)status != POCKET_GL_FRAMEBUFFER_COMPLETE_OES) {
    teardown_gl();
    return 0;
  }
  gl_get_renderbuffer_parameteriv(
    POCKET_GL_RENDERBUFFER_OES,
    POCKET_GL_RENDERBUFFER_WIDTH_OES,
    &g_gl_width
  );
  gl_get_renderbuffer_parameteriv(
    POCKET_GL_RENDERBUFFER_OES,
    POCKET_GL_RENDERBUFFER_HEIGHT_OES,
    &g_gl_height
  );
  if (g_gl_width <= 0 || g_gl_height <= 0) {
    teardown_gl();
    return 0;
  }
  if (
    g_gl_width != POCKET_LOGICAL_WIDTH * POCKET_RASTER_DENSITY ||
    g_gl_height != POCKET_LOGICAL_HEIGHT * POCKET_RASTER_DENSITY
  ) {
    teardown_gl();
    return 0;
  }
  if (pocket_qjs_program_native_flags(g_program) & 1U) {
    if (!gl_renderbuffer_storage) { teardown_gl(); return 0; }
    gl_gen_renderbuffers(1, &g_gl_depthbuffer);
    gl_bind_renderbuffer(POCKET_GL_RENDERBUFFER_OES, g_gl_depthbuffer);
    gl_renderbuffer_storage(POCKET_GL_RENDERBUFFER_OES, 0x81a5U, g_gl_width, g_gl_height);
    gl_framebuffer_renderbuffer(POCKET_GL_FRAMEBUFFER_OES, 0x8d00U,
      POCKET_GL_RENDERBUFFER_OES, g_gl_depthbuffer);
    gl_bind_renderbuffer(POCKET_GL_RENDERBUFFER_OES, g_gl_renderbuffer);
    if (gl_check_framebuffer_status(POCKET_GL_FRAMEBUFFER_OES) != POCKET_GL_FRAMEBUFFER_COMPLETE_OES) {
      teardown_gl(); return 0;
    }
  }
  g_drawable_width = g_gl_width;
  g_drawable_height = g_gl_height;
  g_gl_ready = 1;
  return 1;
}

/* Shared by both capture paths: write `length` bytes and clear the request. */
static void write_capture(const uint8_t *pixels, size_t length) {
  int descriptor = open(POCKET_CAPTURE_OUTPUT_PATH, O_WRONLY | O_CREAT | O_TRUNC, 0644);
  size_t written = 0;
  if (descriptor < 0) {
    return;
  }
  while (written < length) {
    ssize_t count = write(descriptor, pixels + written, length - written);
    if (count <= 0) break;
    written += (size_t)count;
  }
  (void)close(descriptor);
  (void)unlink(POCKET_CAPTURE_REQUEST_PATH);
}

/*
 * Read the just-drawn frame back off the GPU when asked. GL reports rows
 * bottom-up; the raw dump is left in that order and the host-side tool flips
 * it, so nothing here has an opinion about image formats.
 */
static void capture_frame_if_requested(void) {
  size_t length;
  uint8_t *pixels;

  if (access(POCKET_CAPTURE_REQUEST_PATH, F_OK) != 0) {
    return;
  }
  if (g_gl_width <= 0 || g_gl_height <= 0) {
    return;
  }
  length = (size_t)g_gl_width * (size_t)g_gl_height * 4U;
  pixels = (uint8_t *)malloc(length);
  if (pixels == NULL) {
    return;
  }
  glFinish();
  /* GL_RGBA + GL_UNSIGNED_BYTE is the one combination ES 1.1 always allows. */
  glReadPixels(0, 0, g_gl_width, g_gl_height, 0x1908U, 0x1401U, pixels);
  write_capture(pixels, length);
  free(pixels);
}

/*
 * Draw one frame through the GPU. Zero means fall back for good.
 *
 * `submitted_us` is set to the cost of walking the DrawList into GL, which is
 * the number that says whether there is headroom. The remaining time is
 * `presentRenderbuffer:` blocking until the next vsync — waiting, not working,
 * and it necessarily grows to fill the frame once the loop is display-synced.
 */
static int present_gl(unsigned long *submitted_us) {
  Class eagl = objc_getClass("EAGLContext");
  unsigned long started;
  if (!g_gl_ready || eagl == NULL) return 0;
  if (!send_bool_class_object(eagl, "setCurrentContext:", g_gl_context)) return 0;
  started = now_us();
  gl_bind_framebuffer(POCKET_GL_FRAMEBUFFER_OES, g_gl_framebuffer);
  if (!pocket_qjs_program_gl_render(g_program, g_gl_width, g_gl_height)) return 0;
  gl_bind_renderbuffer(POCKET_GL_RENDERBUFFER_OES, g_gl_renderbuffer);
  *submitted_us = now_us() - started;
  capture_frame_if_requested();
  return send_bool_uint(
    g_gl_context,
    "presentRenderbuffer:",
    POCKET_GL_RENDERBUFFER_OES
  ) ? 1 : 0;
}

/* FORK ipad2-ios9 (N4d): mensaje «boot stage <etapa>: <detalle>» para el status y la pantalla de error. */
static void fail_boot(const char *stage, const char *detail) {
  char message[POCKET_STATUS_CAPACITY];
  g_boot_stage = stage;
  snprintf(message, sizeof message, "boot stage %s: %s [js=%lu pak=%lu slide=0x%lx target=%s abi=%u %dx%d@%d]",
    stage, detail, g_js_bytes, g_pak_bytes, g_image_slide, POCKETJS_TARGET_ID, (unsigned)POCKETJS_HOST_ABI,
    POCKET_LOGICAL_WIDTH, POCKET_LOGICAL_HEIGHT, POCKET_RASTER_DENSITY);
  fail_runtime(message);
}

static int bytes_equal(const uint8_t *a, const uint8_t *b, size_t length) {
  size_t i;
  for (i = 0; i < length; i += 1) if (a[i] != b[i]) return 0;
  return 1;
}

static int text_equal(const char *a, const char *b) {
  size_t i = 0;
  if (a == NULL || b == NULL) return 0;
  while (a[i] != '\0' && a[i] == b[i]) i += 1;
  return a[i] == b[i];
}

/* FORK ipad2-ios9 (N4d): las comprobaciones de create() de Rust que se pueden ver desde C, con causa. */
static int preflight_embedded(const uint8_t *java_script, size_t java_script_length, const uint8_t *pack, size_t pack_length) {
  char detail[POCKET_STATUS_CAPACITY];
  size_t nul = 0;
  const pocket_profile_facts *facts = pocket_profile.facts;
  if (pocket_comprobar_js(java_script, java_script_length, &nul) < 0) {
    if (java_script_length > 1) {
      snprintf(detail, sizeof detail, "embedded JavaScript has a NUL byte at offset %lu (first bytes %02x %02x %02x %02x)",
        (unsigned long)nul, java_script[0], java_script[1], java_script_length > 2 ? java_script[2] : 0, java_script_length > 3 ? java_script[3] : 0);
    } else {
      snprintf(detail, sizeof detail, "embedded JavaScript is empty");
    }
    fail_boot("preflight.js", detail);
    return 0;
  }
  if (pack == NULL || pack_length == 0) { fail_boot("preflight.pak", "embedded PAK is empty"); return 0; }
  /* POCKETJS_HOST_ABI ya se compara con POCKET_BINDING_GENERATION al compilar; el perfil se mira aquí. */
  if (pocket_profile.host_abi != (uint32_t)POCKET_BINDING_GENERATION) {
    snprintf(detail, sizeof detail, "host ABI %u / profile ABI %u, runtime expects %u",
      (unsigned)POCKETJS_HOST_ABI, (unsigned)pocket_profile.host_abi, (unsigned)POCKET_BINDING_GENERATION);
    fail_boot("preflight.abi", detail);
    return 0;
  }
  if (facts == NULL || facts->display == NULL || facts->display->logical == NULL || facts->display->logical_count == 0) {
    fail_boot("preflight.profile", "compiled profile facts are missing");
    return 0;
  }
  if (facts->id_length != cstring_length(POCKETJS_TARGET_ID) || !bytes_equal(facts->id, (const uint8_t *)POCKETJS_TARGET_ID, facts->id_length) ||
      facts->display->raster_density != (uint32_t)POCKET_RASTER_DENSITY) {
    snprintf(detail, sizeof detail, "profile id/density (%.*s @%u) differ from target %s @%d",
      (int)facts->id_length, (const char *)facts->id, (unsigned)facts->display->raster_density, POCKETJS_TARGET_ID, POCKET_RASTER_DENSITY);
    fail_boot("preflight.profile", detail);
    return 0;
  }
  if (facts->display->logical[0] != (uint32_t)POCKET_LOGICAL_WIDTH || facts->display->logical[1] != (uint32_t)POCKET_LOGICAL_HEIGHT) {
    snprintf(detail, sizeof detail, "profile logical viewport %ux%u differs from host %dx%d",
      (unsigned)facts->display->logical[0], (unsigned)facts->display->logical[1], POCKET_LOGICAL_WIDTH, POCKET_LOGICAL_HEIGHT);
    fail_boot("preflight.profile", detail);
    return 0;
  }
  return 1;
}

static int boot_embedded_runtime(void) {
  size_t java_script_length = 0;
  size_t pack_length = 0;
  pocket_seccion js_section, pak_section;
  int js_status, pak_status;
  g_boot_stage = "sections";
  js_status = pocket_buscar_seccion(_mh_execute_header, "__DATA", "__pocket_js", &js_section);
  pak_status = pocket_buscar_seccion(_mh_execute_header, "__DATA", "__pocket_pak", &pak_section);
  g_image_slide = (unsigned long)js_section.desplazamiento;
  const uint8_t *java_script = js_status == POCKET_SECCION_OK ? js_section.datos : NULL;
  const uint8_t *pack = pak_status == POCKET_SECCION_OK ? pak_section.datos : NULL;
  if (js_status == POCKET_SECCION_OK) java_script_length = js_section.tamano;
  if (pak_status == POCKET_SECCION_OK) pack_length = pak_section.tamano;
  g_js_bytes = (unsigned long)java_script_length;
  g_pak_bytes = (unsigned long)pack_length;
#ifndef POCKET_PACKAGE_RUNTIME
  if (js_status != POCKET_SECCION_OK || pak_status != POCKET_SECCION_OK) {
    char detail[160];
    snprintf(detail, sizeof detail, "__pocket_js: %s; __pocket_pak: %s", pocket_error_seccion(js_status), pocket_error_seccion(pak_status));
    fail_boot("sections", detail);
    return 0;
  }
#endif

#ifdef POCKET_PACKAGE_RUNTIME
  /* No embedded sections: the game is the bundle's app.pocket. */
  if (java_script == NULL || java_script_length == 0) {
    if (g_package_error[0] != '\0') {
      fail_runtime(g_package_error);
      return 0;
    }
    java_script = g_package.javascript;
    java_script_length = g_package.javascript_length;
    pack = g_package.pak;
    pack_length = g_package.pak_length;
  }
#endif

  /* The packager adds a C terminator for diagnostics; JS_Eval wants byte length. */
  if (java_script != NULL && java_script_length > 0 && java_script[java_script_length - 1] == 0) {
    java_script_length -= 1;
  }
  if (java_script == NULL || java_script_length == 0) {
    fail_boot("sections", "Mach-O section __DATA,__pocket_js is missing or empty");
    return 0;
  }
  if (pack == NULL || pack_length == 0) {
    fail_boot("sections", "Mach-O section __DATA,__pocket_pak is missing or empty");
    return 0;
  }
  g_boot_stage = "preflight";
  if (!preflight_embedded(java_script, java_script_length, pack, pack_length)) return 0;
  g_boot_stage = "qjs.create";
  if (!g_program) g_program = pocket_qjs_program_create();
  if (!g_program) { fail_boot("qjs.create", "pocket_qjs_program_create returned NULL"); return 0; }
  g_boot_stage = "rust.create";
  if (!pocket_qjs_program_boot(g_program,
    (const char *)java_script,
    java_script_length,
    pack,
    pack_length,
    POCKET_LOGICAL_WIDTH,
    POCKET_LOGICAL_HEIGHT,
#ifdef POCKET_PACKAGE_RUNTIME
    (uint32_t)g_package_density
#else
    POCKET_RASTER_DENSITY
#endif
  )) {
    /*
     * pocket_qjs_program.c deja este texto cuando create_program() devuelve NULL sin causa (el upstream no la
     * expone). La comprobación previa ya pasó, así que el fallo está dentro de create() de Rust.
     */
    const char *upstream_error = pocket_qjs_program_error(g_program);
    if (text_equal(upstream_error, "PocketJS program allocation or configuration failed")) {
      fail_boot("rust.create", "pocket_native_program_create_profile returned NULL after the C preflight passed; the upstream does not report which check failed");
    } else {
      fail_boot("qjs.boot", upstream_error);
    }
    return 0;
  }

  g_state = POCKET_STATE_RUNNING;
  g_boot_stage = "gl.setup";
  /*
   * GL comes up only after the core exists, because the backend allocates its
   * white texture and vertex buffer against the live Ui. Both halves must
   * succeed together or neither counts.
   */
  if (setup_gl(g_view)) {
    g_boot_stage = "gl.initialize";
    if (pocket_qjs_program_gl_initialize(g_program)) {
      g_renderer = "gles1";
      copy_status_message("Running on OpenGL ES 1.1");
    } else {
      teardown_gl();
    }
  }
  if (!g_gl_ready) {
    char detail[160];
    snprintf(detail, sizeof detail, "OpenGL ES 1.1 drawable unavailable or GL init failed (drawable %ldx%ld, expected %dx%d)",
      (long)g_drawable_width, (long)g_drawable_height, POCKET_LOGICAL_WIDTH * POCKET_RASTER_DENSITY, POCKET_LOGICAL_HEIGHT * POCKET_RASTER_DENSITY);
    fail_boot(g_boot_stage, detail);
    return 0;
  }
  g_boot_stage = "running";
  return 1;
}


/* ===========================================================================
 * FORK ipad2-ios9 (Fase 5): puente HTTP(S) de SOLO LECTURA para el calendario.
 * Diseño, superficie y riesgos: Resultado.md («Red host Fase5») y docs/CONTRATO_BACKEND_CALENDARIO.md §5.
 *   - Se instala como extensión nativa del upstream (PocketNativeExtensionV1.boot recibe el JSContext):
 *     globalThis.http.{get,poll,cancel} y globalThis.__CALENDARIO_BACKEND.
 *   - NSURLSession efímera, TLS >= 1.2, 30 s, delegado en la cola principal (sin hilos propios).
 *   - Solo GET, solo la URL base del archivo de configuración (+ «?query» restringida), sin redirecciones,
 *     cuerpo <= 512 KiB. Las cabeceras del guest se ignoran: el host pone Accept y Authorization.
 *   - El token se lee de un archivo 600 fuera del bundle; NUNCA se escribe en el status ni en logs, y el
 *     guest solo recibe un marcador.
 *   - Fuera del primer plano (N4h) se cancelan las peticiones y get() devuelve 0.
 *   - Fase 5 calendarios reales: cabecera opcional x-vercel-protection-bypass (campo "bypass" del archivo),
 *     caché en disco globalThis.cacheCalendario, y status http=pendiente|ok|error + http_ultima_sync=HH:MM.
 * ======================================================================== */
#define POCKET_HTTP_CONFIG_PATH "/var/mobile/Library/Preferences/dev.local.calendario-ipad2.backend.json"
#define POCKET_HTTP_CONFIG_MAX 4096
#define POCKET_HTTP_BASE_MAX 512
#define POCKET_HTTP_URL_MAX 1024
#define POCKET_HTTP_TOKEN_MIN 32
#define POCKET_HTTP_TOKEN_MAX 256
#define POCKET_HTTP_BODY_MAX (512U * 1024U)
#define POCKET_HTTP_SLOTS 2
#define POCKET_HTTP_TIMEOUT_REQUEST 30.0
#define POCKET_HTTP_TIMEOUT_RESOURCE 35.0
#define POCKET_HTTP_TLS12 8 /* kTLSProtocol12 de Security/SecureTransport.h */
#define POCKET_HTTP_GUEST_TOKEN "gestionado-por-el-host"
/* FORK ipad2-ios9 (Fase 5 calendarios reales): secreto OPCIONAL «Protection Bypass for Automation» de Vercel
 * (campo "bypass" del mismo archivo). Se envía como cabecera x-vercel-protection-bypass; nunca al guest ni al status. */
#define POCKET_HTTP_BYPASS_MIN 16
#define POCKET_HTTP_BYPASS_MAX 128
/* Caché en disco del guest (globalThis.cacheCalendario): fuera del bundle, 600, escritura atómica. */
#define POCKET_CACHE_PATH "/var/mobile/Library/Caches/dev.local.calendario-ipad2.eventos.json"
#define POCKET_CACHE_TMP_PATH "/var/mobile/Library/Caches/dev.local.calendario-ipad2.eventos.json.tmp"
#define POCKET_CACHE_MAX (1024U * 1024U)

typedef enum {
  POCKET_HTTP_FREE = 0,
  POCKET_HTTP_PENDING = 1,
  POCKET_HTTP_DONE = 2
} PocketHttpSlotState;

typedef struct {
  PocketHttpSlotState state;
  int32_t handle;
  id task;
  int status;
  uint8_t *body;
  size_t length;
  int too_large;
} PocketHttpSlot;

/* Disposición de un bloque de Apple (ABI pública de Blocks): solo se usa para INVOCAR el
 * completionHandler de redirección; el host nunca crea bloques. */
typedef struct {
  void *isa;
  int flags;
  int reserved;
  void (*invoke)(void);
} PocketBlockLayout;

static PocketHttpSlot g_http_slots[POCKET_HTTP_SLOTS];
static char g_http_base[POCKET_HTTP_BASE_MAX + 1];
static size_t g_http_base_length;
static char g_http_authorization[POCKET_HTTP_TOKEN_MAX + 8];
static char g_http_bypass[POCKET_HTTP_BYPASS_MAX + 1];
static double g_http_interval_min = 15.0;
static id g_http_session;
static int32_t g_http_next_handle = 1;

static void http_wipe(void *pointer, size_t length) {
  volatile uint8_t *bytes = (volatile uint8_t *)pointer;
  size_t index;
  for (index = 0; index < length; index += 1) bytes[index] = 0;
}

/* Caracteres de una URL base: ASCII visible sin espacios, comillas, ángulos, barra invertida,
 * fragmento ni query. */
static int http_base_char(char c) {
  return c > 0x20 && c < 0x7f && c != '"' && c != '<' && c != '>' && c != '\\' && c != '^' &&
    c != '`' && c != '{' && c != '|' && c != '}' && c != '#' && c != '?' && c != '@';
}

/* Caracteres de la query que arma el guest (urlConsulta: desde=YYYY-MM-DD&hasta=YYYY-MM-DD). */
static int http_query_char(char c) {
  return (c >= 'A' && c <= 'Z') || (c >= 'a' && c <= 'z') || (c >= '0' && c <= '9') ||
    c == '-' || c == '_' || c == '.' || c == '=' || c == '&' || c == '%';
}

static int http_token_char(char c) {
  return (c >= 'A' && c <= 'Z') || (c >= 'a' && c <= 'z') || (c >= '0' && c <= '9') ||
    c == '-' || c == '_' || c == '.' || c == '~' || c == '+' || c == '/' || c == '=';
}

/* https://<autoridad sin @>[/ruta]; sin query ni fragmento. */
static int http_base_valid(const char *url, size_t length) {
  static const char scheme[] = "https://";
  size_t index;
  size_t authority = 0;
  if (length <= sizeof scheme - 1 || length > POCKET_HTTP_BASE_MAX) return 0;
  if (!bytes_equal((const uint8_t *)url, (const uint8_t *)scheme, sizeof scheme - 1)) return 0;
  for (index = 0; index < length; index += 1) {
    if (!http_base_char(url[index])) return 0;
  }
  for (index = sizeof scheme - 1; index < length && url[index] != '/'; index += 1) authority += 1;
  return authority > 0;
}

static int http_token_valid(const char *token, size_t length) {
  size_t index;
  if (length < POCKET_HTTP_TOKEN_MIN || length > POCKET_HTTP_TOKEN_MAX) return 0;
  for (index = 0; index < length; index += 1) {
    if (!http_token_char(token[index])) return 0;
  }
  return 1;
}

/* Lista permitida de UN origen: la base exacta, o la base + «?» + query restringida. */
static int http_url_allowed(const char *url, size_t length) {
  size_t index;
  if (g_http_base_length == 0 || length < g_http_base_length || length > POCKET_HTTP_URL_MAX) return 0;
  if (!bytes_equal((const uint8_t *)url, (const uint8_t *)g_http_base, g_http_base_length)) return 0;
  if (length == g_http_base_length) return 1;
  if (url[g_http_base_length] != '?' || length == g_http_base_length + 1) return 0;
  for (index = g_http_base_length + 1; index < length; index += 1) {
    if (!http_query_char(url[index])) return 0;
  }
  return 1;
}

static id http_string(const char *text) {
  return ((id (*)(id, SEL, const char *))objc_msgSend)(
    (id)objc_getClass("NSString"), sel_registerName("stringWithUTF8String:"), text);
}

static void http_send_void_double(id receiver, const char *selector, double value) {
  ((void (*)(id, SEL, double))objc_msgSend)(receiver, sel_registerName(selector), value);
}

static void http_send_void_int(id receiver, const char *selector, int value) {
  ((void (*)(id, SEL, int))objc_msgSend)(receiver, sel_registerName(selector), value);
}

static void http_send_void_ulong(id receiver, const char *selector, unsigned long value) {
  ((void (*)(id, SEL, unsigned long))objc_msgSend)(receiver, sel_registerName(selector), value);
}

static void http_set_header(id request, const char *name, const char *value) {
  ((void (*)(id, SEL, id, id))objc_msgSend)(
    request, sel_registerName("setValue:forHTTPHeaderField:"), http_string(value), http_string(name));
}

static PocketHttpSlot *http_slot_for_task(id task) {
  int index;
  if (task == NULL) return NULL;
  for (index = 0; index < POCKET_HTTP_SLOTS; index += 1) {
    if (g_http_slots[index].state == POCKET_HTTP_PENDING && g_http_slots[index].task == task) {
      return &g_http_slots[index];
    }
  }
  return NULL;
}

static PocketHttpSlot *http_slot_for_handle(int32_t handle) {
  int index;
  if (handle <= 0) return NULL;
  for (index = 0; index < POCKET_HTTP_SLOTS; index += 1) {
    if (g_http_slots[index].state != POCKET_HTTP_FREE && g_http_slots[index].handle == handle) {
      return &g_http_slots[index];
    }
  }
  return NULL;
}

static void http_slot_release(PocketHttpSlot *slot) {
  if (slot->task != NULL) send_void(slot->task, "release");
  if (slot->body != NULL) free(slot->body);
  slot->state = POCKET_HTTP_FREE;
  slot->handle = 0;
  slot->task = NULL;
  slot->status = 0;
  slot->body = NULL;
  slot->length = 0;
  slot->too_large = 0;
}

/* Termina una petición: status 0 = fallo (red, TLS, timeout, tamaño, cancelada). El cuerpo solo se
 * conserva para respuestas completas; una fallida nunca entrega bytes parciales. */
static void http_slot_finish(PocketHttpSlot *slot, int status) {
  if (slot->task != NULL) {
    send_void(slot->task, "release");
    slot->task = NULL;
  }
  if (status == 0 && slot->body != NULL) {
    free(slot->body);
    slot->body = NULL;
    slot->length = 0;
  }
  slot->status = status;
  slot->state = POCKET_HTTP_DONE;
  g_http_last_status = status;
  g_http_last_bytes = (unsigned long)slot->length;
  if (status >= 200 && status < 300) {
    g_http_ok += 1;
    g_http_last_success = (long)time(NULL);
    g_http_last_result = 1;
  } else {
    g_http_failures += 1;
    g_http_last_result = 2;
  }
}

/* Delegado NSURLSession (cola principal). */
static void http_did_receive_data(id self, SEL command, id session, id task, id data) {
  PocketHttpSlot *slot = http_slot_for_task(task);
  unsigned long count;
  (void)self;
  (void)command;
  (void)session;
  if (slot == NULL || slot->too_large || slot->body == NULL) return;
  count = send_ulong(data, "length");
  if (count > POCKET_HTTP_BODY_MAX - slot->length) {
    slot->too_large = 1;
    send_void(task, "cancel"); /* didCompleteWithError llega después con NSURLErrorCancelled */
    return;
  }
  ((void (*)(id, SEL, void *, unsigned long))objc_msgSend)(
    data, sel_registerName("getBytes:length:"), slot->body + slot->length, count);
  slot->length += (size_t)count;
}

static void http_did_complete(id self, SEL command, id session, id task, id error) {
  PocketHttpSlot *slot = http_slot_for_task(task);
  id response;
  int status = 0;
  (void)self;
  (void)command;
  (void)session;
  if (slot == NULL) return; /* cancelada por el guest o al salir del primer plano: ya está cerrada */
  if (error == NULL && !slot->too_large) {
    response = send_id(task, "response");
    if (response != NULL && responds_to(response, "statusCode")) {
      long code = ((long (*)(id, SEL))objc_msgSend)(response, sel_registerName("statusCode"));
      status = code > 0 && code < 1000 ? (int)code : 0;
    }
  }
  http_slot_finish(slot, status);
}

/* Sin redirecciones: completionHandler(nil) entrega la respuesta 3xx tal cual. */
static void http_will_redirect(id self, SEL command, id session, id task, id response, id request, void *handler) {
  PocketBlockLayout *block = (PocketBlockLayout *)handler;
  (void)self;
  (void)command;
  (void)session;
  (void)task;
  (void)response;
  (void)request;
  if (block != NULL) ((void (*)(void *, id))block->invoke)(block, NULL);
}

static Class http_delegate_class(void) {
  Class cls = objc_getClass("PocketJSHttpDelegate");
  if (cls != NULL) return cls;
  cls = objc_allocateClassPair(objc_getClass("NSObject"), "PocketJSHttpDelegate", 0);
  if (cls == NULL) return NULL;
  if (!(class_addMethod(cls, sel_registerName("URLSession:dataTask:didReceiveData:"),
          (void (*)(void))http_did_receive_data, "v@:@@@") &&
        class_addMethod(cls, sel_registerName("URLSession:task:didCompleteWithError:"),
          (void (*)(void))http_did_complete, "v@:@@@") &&
        class_addMethod(cls, sel_registerName("URLSession:task:willPerformHTTPRedirection:newRequest:completionHandler:"),
          (void (*)(void))http_will_redirect, "v@:@@@@@?"))) {
    return NULL;
  }
  objc_registerClassPair(cls);
  return cls;
}

static int http_create_session(void) {
  Class configuration_class = objc_getClass("NSURLSessionConfiguration");
  Class session_class = objc_getClass("NSURLSession");
  Class queue_class = objc_getClass("NSOperationQueue");
  Class delegate_class = http_delegate_class();
  id configuration;
  id delegate;
  if (configuration_class == NULL || session_class == NULL || queue_class == NULL || delegate_class == NULL) return 0;
  configuration = send_id((id)configuration_class, "ephemeralSessionConfiguration");
  if (configuration == NULL) return 0;
  http_send_void_double(configuration, "setTimeoutIntervalForRequest:", POCKET_HTTP_TIMEOUT_REQUEST);
  http_send_void_double(configuration, "setTimeoutIntervalForResource:", POCKET_HTTP_TIMEOUT_RESOURCE);
  http_send_void_int(configuration, "setTLSMinimumSupportedProtocol:", POCKET_HTTP_TLS12);
  send_void_bool(configuration, "setHTTPShouldSetCookies:", NO);
  http_send_void_ulong(configuration, "setHTTPCookieAcceptPolicy:", 1UL); /* Never */
  send_void_object(configuration, "setURLCache:", NULL);
  http_send_void_ulong(configuration, "setRequestCachePolicy:", 1UL); /* ReloadIgnoringLocalCacheData */
  http_send_void_ulong(configuration, "setHTTPMaximumConnectionsPerHost:", (unsigned long)POCKET_HTTP_SLOTS);
  delegate = send_id(send_id((id)delegate_class, "alloc"), "init");
  if (delegate == NULL) return 0;
  g_http_session = ((id (*)(id, SEL, id, id, id))objc_msgSend)(
    (id)session_class,
    sel_registerName("sessionWithConfiguration:delegate:delegateQueue:"),
    configuration,
    delegate,
    send_id((id)queue_class, "mainQueue"));
  send_void(delegate, "release"); /* la sesión retiene a su delegado */
  if (g_http_session == NULL) return 0;
  send_void(g_http_session, "retain");
  return 1;
}

/* Lee y valida el archivo de configuración. Devuelve el estado para el status. */
static const char *http_load_config(JSContext *context) {
  char buffer[POCKET_HTTP_CONFIG_MAX + 1];
  struct stat info;
  ssize_t count;
  size_t total = 0;
  const char *result = "config-invalida";
  JSValue config;
  JSValue url_value;
  JSValue token_value;
  JSValue interval_value;
  JSValue bypass_value;
  int descriptor = open(POCKET_HTTP_CONFIG_PATH, O_RDONLY | O_NOFOLLOW);
  if (descriptor < 0) return "sin-config";
  if (fstat(descriptor, &info) != 0 || !S_ISREG(info.st_mode) || info.st_uid != getuid() ||
      (info.st_mode & 077) != 0 || info.st_size < 2 || info.st_size > POCKET_HTTP_CONFIG_MAX) {
    (void)close(descriptor);
    return "config-invalida";
  }
  while (total < (size_t)info.st_size) {
    count = read(descriptor, buffer + total, (size_t)info.st_size - total);
    if (count <= 0) break;
    total += (size_t)count;
  }
  (void)close(descriptor);
  if (total != (size_t)info.st_size) {
    http_wipe(buffer, sizeof buffer);
    return "config-invalida";
  }
  buffer[total] = '\0';
  config = JS_ParseJSON(context, buffer, total, "backend-config");
  http_wipe(buffer, sizeof buffer);
  if (JS_IsException(config)) {
    JS_FreeValue(context, JS_GetException(context));
    return "config-invalida";
  }
  url_value = JS_GetPropertyStr(context, config, "url");
  token_value = JS_GetPropertyStr(context, config, "token");
  interval_value = JS_GetPropertyStr(context, config, "intervaloMin");
  bypass_value = JS_GetPropertyStr(context, config, "bypass");
  if (JS_IsString(url_value) && JS_IsString(token_value)) {
    size_t url_length = 0;
    size_t token_length = 0;
    const char *url = JS_ToCStringLen(context, &url_length, url_value);
    const char *token = JS_ToCStringLen(context, &token_length, token_value);
    if (url != NULL && token != NULL && http_base_valid(url, url_length) && http_token_valid(token, token_length)) {
      size_t index;
      for (index = 0; index < url_length; index += 1) g_http_base[index] = url[index];
      g_http_base[url_length] = '\0';
      g_http_base_length = url_length;
      (void)snprintf(g_http_authorization, sizeof g_http_authorization, "Bearer %.*s", (int)token_length, token);
      result = "present";
    }
    if (token != NULL) JS_FreeCString(context, token);
    if (url != NULL) JS_FreeCString(context, url);
  }
  if (JS_IsNumber(interval_value)) {
    double minutes = 0.0;
    if (JS_ToFloat64(context, &minutes, interval_value) == 0 && minutes >= 1.0 && minutes <= 1440.0) {
      g_http_interval_min = minutes;
    }
  }
  /* FORK ipad2-ios9 (Fase 5 calendarios reales): "bypass" es opcional; si está y no es válido, la config entera
   * se rechaza (mejor «config-invalida» que un 401 de Vercel difícil de diagnosticar). */
  if (!JS_IsUndefined(bypass_value) && result[0] == 'p') {
    size_t bypass_length = 0;
    const char *bypass = JS_IsString(bypass_value) ? JS_ToCStringLen(context, &bypass_length, bypass_value) : NULL;
    size_t index;
    int valid = bypass != NULL && bypass_length >= POCKET_HTTP_BYPASS_MIN && bypass_length <= POCKET_HTTP_BYPASS_MAX;
    for (index = 0; valid && index < bypass_length; index += 1) {
      if (!http_token_char(bypass[index])) valid = 0;
    }
    if (valid) {
      for (index = 0; index < bypass_length; index += 1) g_http_bypass[index] = bypass[index];
      g_http_bypass[bypass_length] = '\0';
    } else {
      g_http_base_length = 0;
      http_wipe(g_http_authorization, sizeof g_http_authorization);
      result = "config-invalida";
    }
    if (bypass != NULL) JS_FreeCString(context, bypass);
  }
  JS_FreeValue(context, bypass_value);
  JS_FreeValue(context, interval_value);
  JS_FreeValue(context, token_value);
  JS_FreeValue(context, url_value);
  JS_FreeValue(context, config);
  return result;
}

/* Cancela todo lo pendiente y lo deja como fallido (status 0): lo usa la salida del primer plano. */
static void http_suspend(void) {
  int index;
  for (index = 0; index < POCKET_HTTP_SLOTS; index += 1) {
    PocketHttpSlot *slot = &g_http_slots[index];
    if (slot->state == POCKET_HTTP_PENDING) {
      if (slot->task != NULL) send_void(slot->task, "cancel");
      http_slot_finish(slot, 0);
    }
  }
}

/* http.get(url, cabeceras) -> handle > 0 | 0. Las cabeceras del guest se ignoran a propósito. */
static JSValue http_js_get(JSContext *context, JSValueConst this_value, int argc, JSValueConst *argv) {
  size_t length = 0;
  const char *url;
  PocketHttpSlot *slot = NULL;
  id request;
  id ns_url;
  id task;
  int index;
  int32_t handle;
  (void)this_value;
  if (argc < 1 || !JS_IsString(argv[0]) || !g_foreground || g_http_session == NULL || g_http_base_length == 0) {
    return JS_NewInt32(context, 0);
  }
  url = JS_ToCStringLen(context, &length, argv[0]);
  if (url == NULL) {
    JS_FreeValue(context, JS_GetException(context));
    return JS_NewInt32(context, 0);
  }
  if (!http_url_allowed(url, length)) {
    JS_FreeCString(context, url);
    g_http_rejected += 1;
    return JS_NewInt32(context, 0);
  }
  for (index = 0; index < POCKET_HTTP_SLOTS; index += 1) {
    if (g_http_slots[index].state == POCKET_HTTP_FREE) {
      slot = &g_http_slots[index];
      break;
    }
  }
  if (slot == NULL) {
    JS_FreeCString(context, url);
    return JS_NewInt32(context, 0);
  }
  ns_url = send_id_object((id)objc_getClass("NSURL"), "URLWithString:", http_string(url));
  JS_FreeCString(context, url);
  if (ns_url == NULL) {
    g_http_rejected += 1;
    return JS_NewInt32(context, 0);
  }
  request = send_id_object((id)objc_getClass("NSMutableURLRequest"), "requestWithURL:", ns_url);
  if (request == NULL) return JS_NewInt32(context, 0);
  send_void_object(request, "setHTTPMethod:", http_string("GET"));
  http_send_void_double(request, "setTimeoutInterval:", POCKET_HTTP_TIMEOUT_REQUEST);
  send_void_bool(request, "setHTTPShouldHandleCookies:", NO);
  http_set_header(request, "Accept", "application/json");
  http_set_header(request, "Authorization", g_http_authorization);
  if (g_http_bypass[0] != '\0') http_set_header(request, "x-vercel-protection-bypass", g_http_bypass);
  slot->body = (uint8_t *)malloc(POCKET_HTTP_BODY_MAX);
  if (slot->body == NULL) return JS_NewInt32(context, 0);
  task = send_id_object(g_http_session, "dataTaskWithRequest:", request);
  if (task == NULL) {
    free(slot->body);
    slot->body = NULL;
    return JS_NewInt32(context, 0);
  }
  handle = g_http_next_handle;
  g_http_next_handle = g_http_next_handle >= 0x3fffffff ? 1 : g_http_next_handle + 1;
  slot->state = POCKET_HTTP_PENDING;
  slot->handle = handle;
  slot->task = send_id(task, "retain");
  slot->status = 0;
  slot->length = 0;
  slot->too_large = 0;
  g_http_last_attempt = (long)time(NULL);
  send_void(task, "resume");
  return JS_NewInt32(context, handle);
}

/* http.poll(handle) -> null (pendiente) | { status, body }. Un handle desconocido es un fallo. */
static JSValue http_js_poll(JSContext *context, JSValueConst this_value, int argc, JSValueConst *argv) {
  int32_t handle = 0;
  PocketHttpSlot *slot;
  JSValue result;
  (void)this_value;
  if (argc >= 1 && JS_ToInt32(context, &handle, argv[0]) != 0) {
    JS_FreeValue(context, JS_GetException(context));
    handle = 0;
  }
  slot = http_slot_for_handle(handle);
  if (slot != NULL && slot->state == POCKET_HTTP_PENDING) return JS_NULL;
  result = JS_NewObject(context);
  if (JS_IsException(result)) return result;
  if (slot == NULL) {
    JS_SetPropertyStr(context, result, "status", JS_NewInt32(context, 0));
    JS_SetPropertyStr(context, result, "body", JS_NewString(context, ""));
    return result;
  }
  JS_SetPropertyStr(context, result, "status", JS_NewInt32(context, slot->status));
  JS_SetPropertyStr(context, result, "body",
    slot->body != NULL ? JS_NewStringLen(context, (const char *)slot->body, slot->length) : JS_NewString(context, ""));
  http_slot_release(slot);
  return result;
}

/* http.cancel(handle): libera el hueco; la respuesta tardía de NSURLSession se ignora. */
static JSValue http_js_cancel(JSContext *context, JSValueConst this_value, int argc, JSValueConst *argv) {
  int32_t handle = 0;
  PocketHttpSlot *slot;
  (void)this_value;
  if (argc >= 1 && JS_ToInt32(context, &handle, argv[0]) != 0) {
    JS_FreeValue(context, JS_GetException(context));
    return JS_UNDEFINED;
  }
  slot = http_slot_for_handle(handle);
  if (slot != NULL) {
    if (slot->state == POCKET_HTTP_PENDING && slot->task != NULL) {
      send_void(slot->task, "cancel");
      g_http_failures += 1;
    }
    http_slot_release(slot);
  }
  return JS_UNDEFINED;
}

/*
 * FORK ipad2-ios9 (Fase 5 calendarios reales): caché en disco del guest. El runtime nativo no monta el módulo
 * «fs» de PocketJS, así que sin esto el guest no puede ver lo último descargado sin conexión.
 *   cacheCalendario.leer()        -> texto | null   (null: no hay archivo, o no es regular/propio/600/<= 1 MiB)
 *   cacheCalendario.escribir(txt) -> true | false   (<= 1 MiB; temporal 600 + rename: nunca un archivo a medias)
 * Ruta fija fuera del bundle; O_NOFOLLOW (sin enlaces simbólicos). El contenido son eventos ya normalizados
 * (sin URL ni clave). El status solo dice cache_disco=sin-archivo|ok|error y cache_disco_bytes.
 */
static JSValue cache_js_leer(JSContext *context, JSValueConst this_value, int argc, JSValueConst *argv) {
  struct stat info;
  char *buffer;
  size_t total = 0;
  ssize_t count;
  JSValue result;
  int descriptor;
  (void)this_value;
  (void)argc;
  (void)argv;
  descriptor = open(POCKET_CACHE_PATH, O_RDONLY | O_NOFOLLOW);
  if (descriptor < 0) {
    g_cache_state = "sin-archivo";
    return JS_NULL;
  }
  if (fstat(descriptor, &info) != 0 || !S_ISREG(info.st_mode) || info.st_uid != getuid() ||
      (info.st_mode & 077) != 0 || info.st_size < 2 || (size_t)info.st_size > POCKET_CACHE_MAX) {
    (void)close(descriptor);
    g_cache_state = "error";
    return JS_NULL;
  }
  buffer = (char *)malloc((size_t)info.st_size);
  if (buffer == NULL) {
    (void)close(descriptor);
    g_cache_state = "error";
    return JS_NULL;
  }
  while (total < (size_t)info.st_size) {
    count = read(descriptor, buffer + total, (size_t)info.st_size - total);
    if (count <= 0) break;
    total += (size_t)count;
  }
  (void)close(descriptor);
  if (total != (size_t)info.st_size) {
    free(buffer);
    g_cache_state = "error";
    return JS_NULL;
  }
  result = JS_NewStringLen(context, buffer, total);
  free(buffer);
  g_cache_state = "ok";
  g_cache_bytes = (unsigned long)total;
  return result;
}

static JSValue cache_js_escribir(JSContext *context, JSValueConst this_value, int argc, JSValueConst *argv) {
  size_t length = 0;
  size_t written = 0;
  ssize_t count;
  const char *text;
  int descriptor;
  int ok;
  (void)this_value;
  if (argc < 1 || !JS_IsString(argv[0])) return JS_FALSE;
  text = JS_ToCStringLen(context, &length, argv[0]);
  if (text == NULL) {
    JS_FreeValue(context, JS_GetException(context));
    return JS_FALSE;
  }
  if (length < 2 || length > POCKET_CACHE_MAX) {
    JS_FreeCString(context, text);
    g_cache_state = "error";
    return JS_FALSE;
  }
  descriptor = open(POCKET_CACHE_TMP_PATH, O_WRONLY | O_CREAT | O_TRUNC | O_NOFOLLOW, 0600);
  if (descriptor < 0) {
    JS_FreeCString(context, text);
    g_cache_state = "error";
    return JS_FALSE;
  }
  ok = fchmod(descriptor, 0600) == 0;
  while (ok && written < length) {
    count = write(descriptor, text + written, length - written);
    if (count <= 0) ok = 0;
    else written += (size_t)count;
  }
  if (ok && fsync(descriptor) != 0) ok = 0;
  if (close(descriptor) != 0) ok = 0;
  JS_FreeCString(context, text);
  if (ok && rename(POCKET_CACHE_TMP_PATH, POCKET_CACHE_PATH) != 0) ok = 0;
  if (!ok) {
    (void)unlink(POCKET_CACHE_TMP_PATH);
    g_cache_state = "error";
    return JS_FALSE;
  }
  g_cache_state = "ok";
  g_cache_bytes = (unsigned long)length;
  return JS_TRUE;
}

/* FORK ipad2-ios9 (rediseño): lectura de batería real mediante UIDevice.
 * Devuelve { nivel: 0..100 | -1, estado: 0..3 } donde estado es UIDeviceBatteryState
 * (0 desconocido, 1 sin conectar, 2 cargando, 3 llena). */
static JSValue bateria_js_leer(JSContext *context, JSValueConst this_value, int argc, JSValueConst *argv) {
  id device;
  float raw_level = -1.0f;
  long state = 0;
  int nivel = -1;
  JSValue result;
  (void)this_value;
  (void)argc;
  (void)argv;
  device = send_id((id)objc_getClass("UIDevice"), "currentDevice");
  if (device != NULL) {
    if (responds_to(device, "setBatteryMonitoringEnabled:")) {
      send_void_bool(device, "setBatteryMonitoringEnabled:", YES);
    }
    if (responds_to(device, "batteryLevel")) {
      raw_level = send_float(device, "batteryLevel");
    }
    if (responds_to(device, "batteryState")) {
      state = send_long(device, "batteryState");
    }
  }
  if (raw_level >= 0.0f && raw_level <= 1.0f) {
    nivel = (int)(raw_level * 100.0f + 0.5f);
  }
  result = JS_NewObject(context);
  if (JS_IsException(result)) return result;
  JS_SetPropertyStr(context, result, "nivel", JS_NewInt32(context, nivel));
  JS_SetPropertyStr(context, result, "estado", JS_NewInt32(context, (int32_t)state));
  return result;
}

static int32_t http_extension_boot(JSContext *context, const uint8_t *pak, size_t pak_length,
                                   int32_t viewport_width, int32_t viewport_height) {
  JSValue global;
  JSValue http;
  JSValue bateria;
  int status = 0;
  (void)pak;
  (void)pak_length;
  (void)viewport_width;
  (void)viewport_height;
  g_http_state = http_load_config(context);
  if (g_http_state[0] == 'p' && !http_create_session()) g_http_state = "config-invalida";
  if (g_http_session == NULL) {
    g_http_base_length = 0;
    http_wipe(g_http_authorization, sizeof g_http_authorization);
    http_wipe(g_http_bypass, sizeof g_http_bypass);
  }
  global = JS_GetGlobalObject(context);
  http = JS_NewObject(context);
  status |= JS_SetPropertyStr(context, http, "get", JS_NewCFunction(context, http_js_get, "get", 2));
  status |= JS_SetPropertyStr(context, http, "poll", JS_NewCFunction(context, http_js_poll, "poll", 1));
  status |= JS_SetPropertyStr(context, http, "cancel", JS_NewCFunction(context, http_js_cancel, "cancel", 1));
  status |= JS_SetPropertyStr(context, global, "http", http);
  bateria = JS_NewObject(context);
  status |= JS_SetPropertyStr(context, bateria, "leer", JS_NewCFunction(context, bateria_js_leer, "leer", 0));
  status |= JS_SetPropertyStr(context, global, "bateria", bateria);
  if (g_http_session != NULL) {
    JSValue backend = JS_NewObject(context);
    status |= JS_SetPropertyStr(context, backend, "url", JS_NewStringLen(context, g_http_base, g_http_base_length));
    status |= JS_SetPropertyStr(context, backend, "token", JS_NewString(context, POCKET_HTTP_GUEST_TOKEN));
    status |= JS_SetPropertyStr(context, backend, "intervaloMin", JS_NewFloat64(context, g_http_interval_min));
    status |= JS_SetPropertyStr(context, global, "__CALENDARIO_BACKEND", backend);
    /* FORK ipad2-ios9 (Fase 5 calendarios reales): caché en disco, solo con configuración válida. */
    {
      JSValue cache = JS_NewObject(context);
      status |= JS_SetPropertyStr(context, cache, "leer", JS_NewCFunction(context, cache_js_leer, "leer", 0));
      status |= JS_SetPropertyStr(context, cache, "escribir", JS_NewCFunction(context, cache_js_escribir, "escribir", 1));
      status |= JS_SetPropertyStr(context, global, "cacheCalendario", cache);
    }
  }
  JS_FreeValue(context, global);
  if (status < 0) {
    JS_FreeValue(context, JS_GetException(context));
    return 0;
  }
  return 1;
}

static void http_extension_shutdown(int32_t gl_context_current) {
  int index;
  (void)gl_context_current;
  for (index = 0; index < POCKET_HTTP_SLOTS; index += 1) {
    PocketHttpSlot *slot = &g_http_slots[index];
    if (slot->state == POCKET_HTTP_PENDING && slot->task != NULL) send_void(slot->task, "cancel");
    if (slot->state != POCKET_HTTP_FREE) http_slot_release(slot);
  }
  if (g_http_session != NULL) {
    send_void(g_http_session, "invalidateAndCancel");
    send_void(g_http_session, "release");
    g_http_session = NULL;
  }
  g_http_base_length = 0;
  http_wipe(g_http_authorization, sizeof g_http_authorization);
  http_wipe(g_http_bypass, sizeof g_http_bypass);
}

static const PocketNativeExtensionV1 g_http_extension = {
  POCKET_NATIVE_EXTENSION_ABI_V1,
  (uint32_t)sizeof(PocketNativeExtensionV1),
  0,
  http_extension_boot,
  http_extension_shutdown,
  NULL,
  NULL,
  NULL,
  NULL,
};

/* Proveedor de la extensión (el núcleo Rust se compila SIN standalone-extension-provider). */
const PocketNativeExtensionV1 *pocket_native_extension_v1(void) {
  return &g_http_extension;
}

/* FORK ipad2-ios9 (N4g): entrar o salir del primer plano. Idempotente (resign + background llegan seguidos). */
static void set_foreground(int active) {
  if (active == g_foreground) return;
  g_foreground = active;
  if (g_timer != NULL) send_void_bool(g_timer, "setPaused:", active ? NO : YES);
  if (!active) {
    g_lifecycle_pauses += 1;
    http_suspend(); /* Fase 5: ninguna petición sigue viva fuera del primer plano */
    if (g_gl_ready) {
      /* Apple: terminar el trabajo GL encolado antes de dejar el primer plano. */
      Class eagl = objc_getClass("EAGLContext");
      if (eagl != NULL && send_bool_class_object(eagl, "setCurrentContext:", g_gl_context)) glFinish();
    }
  }
  if (g_state == POCKET_STATE_RUNNING) write_acceptance_record();
}

static void pocket_application_will_resign_active(id self, SEL command, id application) {
  (void)self;
  (void)command;
  (void)application;
  set_foreground(0);
}

static void pocket_application_did_enter_background(id self, SEL command, id application) {
  (void)self;
  (void)command;
  (void)application;
  set_foreground(0);
}

static void pocket_application_did_become_active(id self, SEL command, id application) {
  (void)self;
  (void)command;
  (void)application;
  set_foreground(1);
}

/*
 * FORK ipad2-ios9 (Fase 4l): giro de 180 grados en horizontal.
 * UIDeviceOrientation (NSInteger, 32 bits en armv7): 3 = LandscapeLeft (botón de inicio a la DERECHA),
 * 4 = LandscapeRight (botón a la IZQUIERDA). El controlador sigue siendo solo vertical y sin
 * autorrotación (Info.plist Portrait): UIKit no gira la interfaz, no cambian los bounds de la ventana ni
 * el drawable GL. El host cambia el transform de la vista de contenido entre +pi/2 (3) y -pi/2 (4) alrededor
 * de su centro. locationInView: de la vista invierte ese transform, así que los toques siguen llegando en
 * las coordenadas lógicas 1024x768 (logical_touch_point no cambia) y el invitado no se entera.
 * Vertical, boca arriba/abajo o desconocida: se mantiene la última horizontal (nunca vertical).
 */
#define POCKET_DEVICE_LANDSCAPE_LEFT 3
#define POCKET_DEVICE_LANDSCAPE_RIGHT 4
#define POCKET_ORIENTATION_POLL_FRAMES 15UL

static void apply_landscape_turn(int device_orientation) {
  /* CGAffineTransformMakeRotation(+pi/2) = {0, 1, -1, 0}; (-pi/2) = {0, -1, 1, 0}. */
  CGAffineTransform left_turn = {0.0f, 1.0f, -1.0f, 0.0f, 0.0f, 0.0f};
  CGAffineTransform right_turn = {0.0f, -1.0f, 1.0f, 0.0f, 0.0f, 0.0f};
  if (g_view == NULL) return;
  ((void (*)(id, SEL, CGAffineTransform))objc_msgSend)(
    g_view,
    sel_registerName("setTransform:"),
    device_orientation == POCKET_DEVICE_LANDSCAPE_RIGHT ? right_turn : left_turn
  );
}

/* force = 1 en el arranque; si no, cada POCKET_ORIENTATION_POLL_FRAMES fotogramas y solo sin dedos en
 * pantalla (girar a mitad de un arrastre partiría el gesto). */
static void follow_landscape_orientation(int force) {
  int orientation;
  if (g_orientation_device == NULL) return;
  if (!force && (g_guest_frames % POCKET_ORIENTATION_POLL_FRAMES) != 0) return;
  if (!force && (touch_live_count() > 0 || g_touch_awaiting_completion)) return;
  orientation = (int)((long (*)(id, SEL))objc_msgSend)(g_orientation_device, sel_registerName("orientation"));
  if (orientation != POCKET_DEVICE_LANDSCAPE_LEFT && orientation != POCKET_DEVICE_LANDSCAPE_RIGHT) return;
  if (orientation == g_device_orientation) return;
  g_device_orientation = orientation;
  apply_landscape_turn(orientation);
  g_orientation_turns += 1;
}

static void pocket_tick(id self, SEL command, id timer) {
  PocketContactSnapshot snapshot;
  int completed_touch;
  int delivered_touch;
  int reported_action;
  unsigned long frame_started_us;
  unsigned long present_started_us;
  unsigned long finished_us;
  unsigned long submitted_us = 0;
  (void)self;
  (void)command;
  (void)timer;

  /* FORK ipad2-ios9 (N4g): nunca GL fuera del primer plano, aunque el display link dispare. */
  if (!g_foreground) {
    return;
  }
  if (g_state == POCKET_STATE_STARTING) {
    if (!boot_embedded_runtime()) {
      return;
    }
  }
  if (g_state != POCKET_STATE_RUNNING) {
    return;
  }
  follow_landscape_orientation(0); /* FORK ipad2-ios9 (Fase 4l) */

  pocket_contacts_sample(&g_contacts, &snapshot, POCKET_LOGICAL_WIDTH, POCKET_LOGICAL_HEIGHT,
    POCKET_LOGICAL_WIDTH, POCKET_LOGICAL_HEIGHT);
  pocket_input_frame *frame_input = &snapshot.frame;
  delivered_touch = frame_input->contact_count > 0;
  frame_started_us = now_us();
  if (!pocket_qjs_program_advance(g_program, frame_input, 1)) {
    fail_runtime(pocket_qjs_program_error(g_program));
    return;
  }
  if (frame_input->contact_count) g_last_touch_hit = pocket_qjs_program_last_touch_hit(g_program);
  present_started_us = now_us();
  g_guest_frames += 1;
  {
    int index;
    for (index = 0; index < POCKET_TOUCH_SLOT_COUNT; index += 1) {
      PocketTouchSlot *slot = &g_touch_slots[index];
      if (slot->live) {
        slot->was_sent = 1;
      } else if (slot->ending) {
        /* The release-latched contact has now been delivered once. */
        slot->ending = 0;
        slot->was_sent = 0;
      }
    }
  }
  completed_touch = !delivered_touch && g_touch_awaiting_completion;
  if (completed_touch) {
    g_completed_touch_sequences += 1;
    g_touch_awaiting_completion = 0;
  }
  reported_action = pocket_qjs_program_action_sequence(g_program) != g_observed_action_sequence;
  g_observed_action_sequence = pocket_qjs_program_action_sequence(g_program);
  if (!present_gl(&submitted_us)) {
    teardown_gl();
    fail_runtime("OpenGL ES present failed");
    return;
  }
  finished_us = now_us();
  if (finished_us >= frame_started_us) {
    g_frame_us_total += present_started_us - frame_started_us;
    g_present_us_total += finished_us - present_started_us;
    g_submit_us_total += submitted_us;
    g_timed_frames += 1;
  }
  if (g_guest_frames == 1 || completed_touch || reported_action ||
      g_guest_frames - g_last_record_attempt_frame >= POCKET_STATUS_HEARTBEAT_FRAMES) {
    {
      unsigned long closed_at = now_us();
      if (g_window_start_us != 0 && closed_at > g_window_start_us) {
        g_window_frames = g_guest_frames - g_window_start_frame;
        g_window_us = closed_at - g_window_start_us;
      }
      g_window_start_us = closed_at;
      g_window_start_frame = g_guest_frames;
    }
    if (g_timed_frames > 0) {
      g_frame_us_mean = g_frame_us_total / g_timed_frames;
      g_present_us_mean = g_present_us_total / g_timed_frames;
      g_submit_us_mean = g_submit_us_total / g_timed_frames;
      g_frame_us_total = 0;
      g_present_us_total = 0;
      g_submit_us_total = 0;
      g_timed_frames = 0;
    }
    write_acceptance_record();
  }
}

static void pocket_draw_rect(id self, SEL command, CGRect rect) {
  CGContextRef context = current_graphics_context();
  CGRect bounds;
  (void)command;

  if (context == NULL) {
    if (g_state != POCKET_STATE_FAILED) {
      fail_runtime("UIKit did not expose a current graphics context");
    }
    return;
  }
  bounds = send_rect(self, "bounds");
  (void)rect;
  draw_status(context, bounds);
}

/* FORK ipad2-ios9 (N4d): drawRect: de la vista de error (CALayer normal): el mismo draw_status. */
static void pocket_error_draw_rect(id self, SEL command, CGRect rect) {
  CGContextRef context = current_graphics_context();
  (void)command;
  (void)rect;
  if (context == NULL) return;
  draw_status(context, send_rect(self, "bounds"));
}

static void show_error_view(void) {
  CGRect bounds;
  if (g_error_view != NULL || g_view == NULL) return;
#ifdef POCKET_PACKAGE_RUNTIME
  /* Un paquete rechazado ya usa CALayer (pocket_layer_class). g_package_error solo existe en este modo (N4e). */
  if (g_package_error[0] != '\0') return;
#endif
  bounds = send_rect(g_view, "bounds");
  g_error_view = send_id_rect(send_id(objc_getClass("PocketJSErrorView"), "alloc"), "initWithFrame:", bounds);
  if (g_error_view == NULL) return;
  send_void_object(g_view, "addSubview:", g_error_view);
  send_void(g_error_view, "setNeedsDisplay");
}

static PocketTouchSlot *touch_slot_for(id touch) {
  int index;
  if (touch == NULL) return NULL;
  for (index = 0; index < POCKET_TOUCH_SLOT_COUNT; index += 1) {
    PocketTouchSlot *slot = &g_touch_slots[index];
    if (slot->live && slot->touch == touch) return slot;
  }
  return NULL;
}

static void touch_slot_begin(PocketTouchSlot *slot, id touch, int x, int y) {
  if (!pocket_contact_event(&g_contacts, POCKET_TOUCH_DOWN, (int)(slot - g_touch_slots),
        (float)x, (float)y, POCKET_LOGICAL_WIDTH, POCKET_LOGICAL_HEIGHT)) return;
  slot->touch = touch;
  slot->live = 1;
  if (touch_live_count() > g_touch_max_contacts) g_touch_max_contacts = touch_live_count();
  slot->ending = 0;
  slot->was_sent = 0;
  slot->x = x;
  slot->y = y;
  g_touch_x = x;
  g_touch_y = y;
  g_touch_sequences += 1;
  g_touch_awaiting_completion = 0;
}

static PocketTouchSlot *touch_slot_allocate(void) {
  int index;
  for (index = 0; index < POCKET_TOUCH_SLOT_COUNT; index += 1) {
    PocketTouchSlot *slot = &g_touch_slots[index];
    if (!slot->live && !slot->ending) return slot;
  }
  return NULL;
}

static void touch_slot_move(PocketTouchSlot *slot, int x, int y) {
  pocket_contact_event(&g_contacts, POCKET_TOUCH_MOVE, (int)(slot - g_touch_slots),
    (float)x, (float)y, POCKET_LOGICAL_WIDTH, POCKET_LOGICAL_HEIGHT);
  slot->x = x;
  slot->y = y;
  g_touch_x = x;
  g_touch_y = y;
}

static void touch_slot_end(PocketTouchSlot *slot, int x, int y) {
  if (!slot->live) return;
  touch_slot_move(slot, x, y);
  pocket_contact_event(&g_contacts, POCKET_TOUCH_UP, (int)(slot - g_touch_slots),
    (float)x, (float)y, POCKET_LOGICAL_WIDTH, POCKET_LOGICAL_HEIGHT);
  slot->touch = NULL;
  slot->live = 0;
  if (touch_live_count() == 0) {
    g_touch_awaiting_completion = 1;
  }
  if (slot->was_sent) {
    slot->ending = 0;
  } else {
    /* Keep a very short tap alive until at least one delivered guest frame. */
    slot->ending = 1;
  }
}

typedef void (*PocketTouchVisitor)(id self, id touch, int x, int y);

static void visit_touches(id self, id touches, PocketTouchVisitor visitor) {
  id array;
  unsigned long count;
  unsigned long index;
  if (touches == NULL) return;
  array = send_id(touches, "allObjects");
  if (array == NULL) return;
  count = send_ulong(array, "count");
  g_uikit_touch_events += count;
  for (index = 0; index < count; index += 1) {
    id touch = send_id_ulong(array, "objectAtIndex:", index);
    int x;
    int y;
    if (touch == NULL) continue;
    logical_touch_point(send_point_object(touch, "locationInView:", self), &x, &y);
    visitor(self, touch, x, y);
  }
}

static void visit_touch_began(id self, id touch, int x, int y) {
  PocketTouchSlot *slot;
  (void)self;
  if (touch_slot_for(touch) != NULL) return;
  slot = touch_slot_allocate();
  if (slot == NULL) return;
  touch_slot_begin(slot, touch, x, y);
}

static void visit_touch_moved(id self, id touch, int x, int y) {
  PocketTouchSlot *slot = touch_slot_for(touch);
  (void)self;
  if (slot != NULL) touch_slot_move(slot, x, y);
}

static void visit_touch_ended(id self, id touch, int x, int y) {
  PocketTouchSlot *slot = touch_slot_for(touch);
  (void)self;
  if (slot != NULL) touch_slot_end(slot, x, y);
}

static void visit_touch_cancelled(id self, id touch, int x, int y) {
  PocketTouchSlot *slot = touch_slot_for(touch);
  (void)self;
  if (!slot) return;
  pocket_contact_event(&g_contacts, POCKET_TOUCH_CANCEL, (int)(slot - g_touch_slots),
    (float)x, (float)y, POCKET_LOGICAL_WIDTH, POCKET_LOGICAL_HEIGHT);
  memset(slot, 0, sizeof *slot);
}
static void pocket_touches_cancelled(id self, SEL command, id touches, id event) {
  (void)command; (void)event;
  visit_touches(self, touches, visit_touch_cancelled);
}

static void pocket_touches_began(
  id self,
  SEL command,
  id touches,
  id event
) {
  (void)command;
  (void)event;
  visit_touches(self, touches, visit_touch_began);
}

static void pocket_touches_moved(
  id self,
  SEL command,
  id touches,
  id event
) {
  (void)command;
  (void)event;
  visit_touches(self, touches, visit_touch_moved);
}

static void pocket_touches_ended(
  id self,
  SEL command,
  id touches,
  id event
) {
  (void)command;
  (void)event;
  visit_touches(self, touches, visit_touch_ended);
}

/*
 * Build an NSString without linking Foundation's constant symbols, which is
 * how the default run-loop mode is named. NSDefaultRunLoopMode is exactly
 * @"kCFRunLoopDefaultMode".
 */
static id run_loop_default_mode(void) {
  Class string_class = objc_getClass("NSString");
  if (string_class == NULL) {
    return NULL;
  }
  return ((id (*)(id, SEL, const char *))objc_msgSend)(
    (id)string_class,
    sel_registerName("stringWithUTF8String:"),
    "kCFRunLoopDefaultMode"
  );
}

/* Returns the retained display link. */
static id start_display_link(void) {
  Class link_class = objc_getClass("CADisplayLink");
  Class run_loop_class = objc_getClass("NSRunLoop");
  id link;
  id run_loop;
  id mode;

  if (link_class == NULL || run_loop_class == NULL) {
    return NULL;
  }
  if (!responds_to((id)link_class, "displayLinkWithTarget:selector:")) {
    return NULL;
  }
  link = ((id (*)(id, SEL, id, SEL))objc_msgSend)(
    (id)link_class,
    sel_registerName("displayLinkWithTarget:selector:"),
    g_view,
    sel_registerName("pocketJSTick:")
  );
  if (link == NULL) {
    return NULL;
  }
  run_loop = send_id((id)run_loop_class, "currentRunLoop");
  mode = run_loop_default_mode();
  if (run_loop == NULL || mode == NULL) {
    return NULL;
  }
  ((void (*)(id, SEL, id, id))objc_msgSend)(
    link,
    sel_registerName("addToRunLoop:forMode:"),
    run_loop,
    mode
  );
  /* Autoreleased by the class method; the run loop keeps it alive, and the
   * host retains it so `invalidate` still has a valid receiver at shutdown. */
  return send_id(link, "retain");
}

static void launch_application(id self, id application) {
  (void)self;
  Class window_class = objc_getClass("UIWindow");
  CGRect frame;
  CGRect window_frame;
  int landscape;

  if (g_window != NULL) {
    return;
  }

#ifdef POCKET_KEEP_AWAKE
  /* A remote control must not auto-lock under the thumb: the idle timer is
   * the device's, and the app disables it for its own lifetime. */
  if (responds_to(application, "setIdleTimerDisabled:")) {
    send_void_bool(application, "setIdleTimerDisabled:", YES);
  }
#endif
  send_void_bool(application, "setStatusBarHidden:", YES);
  /*
   * The panel is portrait. A landscape plan (logical width > height) keeps
   * the window at the panel's own size and rotates the content view a
   * quarter turn about its centre — the home button ends up on the right.
   * UIKit inverts that transform for locationInView:, so touches arrive in
   * the view's own 480x320 space and the touch mapping below stays the same;
   * the CAEAGLLayer's drawable follows the view's bounds, so the GL path
   * gets exactly logical x density pixels either way.
   */
  landscape = POCKET_LOGICAL_WIDTH > POCKET_LOGICAL_HEIGHT;
  frame.origin.x = 0.0f;
  frame.origin.y = 0.0f;
  frame.size.width = (float)POCKET_LOGICAL_WIDTH;
  frame.size.height = (float)POCKET_LOGICAL_HEIGHT;
  g_content_frame = frame;
  window_frame = frame;
  if (landscape) {
    window_frame.size.width = frame.size.height;
    window_frame.size.height = frame.size.width;
  }
  g_window = send_id_rect(send_id((id)window_class, "alloc"), "initWithFrame:", window_frame);
  g_view = send_id_rect(send_id(objc_getClass("PocketJSRuntimeView"), "alloc"), "initWithFrame:", frame);

  if (g_window == NULL || g_view == NULL) {
    g_state = POCKET_STATE_FAILED;
    copy_status_message("UIKit could not create the PocketJS window");
    return;
  }
  /*
   * iOS 9 raises NSInternalInconsistencyException when an app linked against
   * SDK 9.x ends launch with a window that has no root view controller. The
   * controller's view is a plain UIView the size of the portrait window; the
   * runtime view sits inside it with the same transform the iPod host applies
   * to the window directly. The controller allows portrait only, so UIKit
   * never rotates the interface and the window bounds stay 768x1024.
   */
  g_root_container = send_id_rect(send_id(objc_getClass("UIView"), "alloc"), "initWithFrame:", window_frame);
  g_root_controller = send_id(send_id(objc_getClass("PocketJSRuntimeViewController"), "alloc"), "init");
  if (g_root_container == NULL || g_root_controller == NULL ||
      !responds_to(g_window, "setRootViewController:")) {
    g_state = POCKET_STATE_FAILED;
    copy_status_message("UIKit could not create the root view controller iOS 9 requires");
    return;
  }
  send_void_object(g_root_controller, "setView:", g_root_container);
  if (landscape) {
    /* CGAffineTransformMakeRotation(+pi/2): a = cos, b = sin, c = -sin,
     * d = cos. The view's centre moves to the window's centre; bounds stay
     * the logical 480x320. */
    CGAffineTransform quarter_turn = {0.0f, 1.0f, -1.0f, 0.0f, 0.0f, 0.0f};
    CGPoint window_centre;
    window_centre.x = window_frame.size.width / 2.0f;
    window_centre.y = window_frame.size.height / 2.0f;
    ((void (*)(id, SEL, CGAffineTransform))objc_msgSend)(
      g_view,
      sel_registerName("setTransform:"),
      quarter_turn
    );
    ((void (*)(id, SEL, CGPoint))objc_msgSend)(g_view, sel_registerName("setCenter:"), window_centre);
    /* FORK ipad2-ios9 (Fase 4l): seguir al iPad entre las dos horizontales (ver apply_landscape_turn). */
    g_orientation_device = send_id((id)objc_getClass("UIDevice"), "currentDevice");
    if (g_orientation_device != NULL &&
        responds_to(g_orientation_device, "beginGeneratingDeviceOrientationNotifications") &&
        responds_to(g_orientation_device, "orientation")) {
      send_void(g_orientation_device, "beginGeneratingDeviceOrientationNotifications");
      follow_landscape_orientation(1);
    } else {
      g_orientation_device = NULL;
    }
  }

  if (POCKET_RASTER_DENSITY > 1) {
    id layer;
    if (!responds_to(g_view, "setContentScaleFactor:")) {
      g_state = POCKET_STATE_FAILED;
      copy_status_message("UIKit view cannot configure Retina scale");
      write_acceptance_record();
      return;
    }
    send_void_float(g_view, "setContentScaleFactor:", (float)POCKET_RASTER_DENSITY);
    layer = send_id(g_view, "layer");
    if (layer != NULL && responds_to(layer, "setContentsScale:")) {
      send_void_float(layer, "setContentsScale:", (float)POCKET_RASTER_DENSITY);
    }
  }

  g_state = POCKET_STATE_STARTING;
  copy_status_message("Starting embedded demo");
  write_acceptance_record();
  if (responds_to(g_view, "setMultipleTouchEnabled:")) {
    send_void_bool(g_view, "setMultipleTouchEnabled:", YES);
  }
  send_void_object(g_root_container, "addSubview:", g_view);
  send_void_object(g_window, "setRootViewController:", g_root_controller);
  send_void(g_window, "makeKeyAndVisible");
  send_void(g_view, "setNeedsDisplay");

  g_timer = start_display_link();
  g_clock = "displaylink";
  if (g_timer == NULL) {
    fail_runtime("UIKit could not schedule the 60 Hz runtime timer");
  }
}

static BOOL pocket_application_did_finish_launching_with_options(
  id self,
  SEL command,
  id application,
  id options
) {
  (void)command;
  (void)options;
  launch_application(self, application);
  return g_window == NULL ? NO : YES;
}

static void terminate_application(void) {
  if (g_state == POCKET_STATE_TERMINATED) {
    return;
  }
  stop_timer();
  g_state = POCKET_STATE_TERMINATED;
  copy_status_message("Application terminated");
  write_acceptance_record();
  teardown_gl();
  pocket_qjs_program_destroy(g_program);
  g_program = NULL;
}

static void pocket_application_will_terminate_with_application(
  id self,
  SEL command,
  id application
) {
  (void)self;
  (void)command;
  (void)application;
  terminate_application();
}

static Class register_view_class(void) {
  Class cls = objc_allocateClassPair(objc_getClass("UIView"), "PocketJSRuntimeView", 0);
  BOOL methods_added;
  if (cls == NULL) {
    return objc_getClass("PocketJSRuntimeView");
  }
  methods_added = class_addMethod(
      cls,
      sel_registerName("drawRect:"),
      (void (*)(void))pocket_draw_rect,
      "v@:{CGRect={CGPoint=ff}{CGSize=ff}}"
    ) &&
    class_addMethod(
      cls,
      sel_registerName("touchesBegan:withEvent:"),
      (void (*)(void))pocket_touches_began,
      "v@:@@"
    ) &&
    class_addMethod(
      cls,
      sel_registerName("touchesMoved:withEvent:"),
      (void (*)(void))pocket_touches_moved,
      "v@:@@"
    ) &&
    class_addMethod(
      cls,
      sel_registerName("touchesEnded:withEvent:"),
      (void (*)(void))pocket_touches_ended,
      "v@:@@"
    ) &&
    class_addMethod(
      cls,
      sel_registerName("touchesCancelled:withEvent:"),
      (void (*)(void))pocket_touches_cancelled,
      "v@:@@"
    ) &&
    class_addMethod(
      cls,
      sel_registerName("pocketJSTick:"),
      (void (*)(void))pocket_tick,
      "v@:@"
    );
  if (!methods_added) {
    return NULL;
  }
  Class meta = object_getClass((id)cls);
  if (!meta || !class_addMethod(meta, sel_registerName("layerClass"),
      (void (*)(void))pocket_layer_class, "#@:")) return NULL;
  objc_registerClassPair(cls);
  return cls;
}

/* UIInterfaceOrientationMaskPortrait = 1 << UIInterfaceOrientationPortrait (1). */
#define POCKET_INTERFACE_ORIENTATION_MASK_PORTRAIT 2U

static unsigned int pocket_controller_supported_orientations(id self, SEL command) {
  (void)self;
  (void)command;
  return POCKET_INTERFACE_ORIENTATION_MASK_PORTRAIT;
}

static BOOL pocket_controller_no(id self, SEL command) {
  (void)self;
  (void)command;
  return NO;
}

static BOOL pocket_controller_yes(id self, SEL command) {
  (void)self;
  (void)command;
  return YES;
}

/* FORK ipad2-ios9 (N4d): vista de error sobre la CAEAGLLayer (sin layerClass propio: CALayer). */
static Class register_error_view_class(void) {
  Class cls = objc_allocateClassPair(objc_getClass("UIView"), "PocketJSErrorView", 0);
  if (cls == NULL) return objc_getClass("PocketJSErrorView");
  if (!class_addMethod(cls, sel_registerName("drawRect:"), (void (*)(void))pocket_error_draw_rect,
        "v@:{CGRect={CGPoint=ff}{CGSize=ff}}")) {
    return NULL;
  }
  objc_registerClassPair(cls);
  return cls;
}

static Class register_view_controller_class(void) {
  Class cls = objc_allocateClassPair(objc_getClass("UIViewController"), "PocketJSRuntimeViewController", 0);
  if (cls == NULL) {
    return objc_getClass("PocketJSRuntimeViewController");
  }
  /* NSUInteger is 32-bit on armv7: "I@:". */
  if (!class_addMethod(cls, sel_registerName("supportedInterfaceOrientations"),
        (void (*)(void))pocket_controller_supported_orientations, "I@:") ||
      !class_addMethod(cls, sel_registerName("shouldAutorotate"),
        (void (*)(void))pocket_controller_no, "c@:") ||
      !class_addMethod(cls, sel_registerName("prefersStatusBarHidden"),
        (void (*)(void))pocket_controller_yes, "c@:")) {
    return NULL;
  }
  objc_registerClassPair(cls);
  return cls;
}

static Class register_delegate_class(void) {
  Class cls = objc_allocateClassPair(objc_getClass("NSObject"), "PocketJSRuntimeDelegate", 0);
  BOOL methods_added;
  if (cls == NULL) {
    return objc_getClass("PocketJSRuntimeDelegate");
  }
  methods_added = class_addMethod(
      cls,
      sel_registerName("application:didFinishLaunchingWithOptions:"),
      (void (*)(void))pocket_application_did_finish_launching_with_options,
      "c@:@@"
    ) &&
    class_addMethod(
      cls,
      sel_registerName("applicationWillTerminate:"),
      (void (*)(void))pocket_application_will_terminate_with_application,
      "v@:@"
    ) &&
    class_addMethod(
      cls,
      sel_registerName("applicationWillResignActive:"),
      (void (*)(void))pocket_application_will_resign_active,
      "v@:@"
    ) &&
    class_addMethod(
      cls,
      sel_registerName("applicationDidEnterBackground:"),
      (void (*)(void))pocket_application_did_enter_background,
      "v@:@"
    ) &&
    class_addMethod(
      cls,
      sel_registerName("applicationDidBecomeActive:"),
      (void (*)(void))pocket_application_did_become_active,
      "v@:@"
    );
  if (!methods_added) {
    return NULL;
  }
  objc_registerClassPair(cls);
  return cls;
}

int main(int argc, char **argv) {
  id pool;
  id delegate_name;
  Class string_class;

  if (register_view_class() == NULL || register_error_view_class() == NULL || register_view_controller_class() == NULL ||
      register_delegate_class() == NULL) {
    return 2;
  }
#ifdef POCKET_PACKAGE_RUNTIME
  load_bundle_package(argc > 0 ? argv[0] : NULL);
#endif

  pool = send_id(send_id((id)objc_getClass("NSAutoreleasePool"), "alloc"), "init");
  string_class = objc_getClass("NSString");
  delegate_name = send_id_object(
    (id)string_class,
    "stringWithUTF8String:",
    (id)"PocketJSRuntimeDelegate"
  );

  {
    int result = UIApplicationMain(argc, argv, NULL, delegate_name);
    send_void(pool, "release");
    return result;
  }
}
