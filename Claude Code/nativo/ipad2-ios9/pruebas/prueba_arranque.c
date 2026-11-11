/*
 * Prueba REAL de nativo/ipad2-ios9/arranque.h sobre el ejecutable armv7 enlazado (paso «prueba-arranque» de
 * nativo/herramientas/ipad2-ios9.ts). Se compila para el Mac con el clang del sistema: no ejecuta código
 * armv7, ejecuta la MISMA función que usa el host sobre los bytes reales del binario.
 *
 *   prueba_arranque <PocketJSiPad2> <app.js.bin> <app.pak>
 *
 * Simula la carga como dyld: copia cada segmento a base + (vmaddr - vmaddr de __TEXT), con dos bases
 * distintas (dos desplazamientos), y comprueba que pocket_buscar_seccion devuelve exactamente los bytes de
 * app.js.bin y app.pak, que la dirección «sin desplazar» de getsectdata() NO es la buena, y que el JS pasa
 * pocket_comprobar_js. Sale con 0 solo si todo coincide.
 */
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include "../arranque.h"

static uint8_t *leer(const char *ruta, size_t *n) {
  FILE *f = fopen(ruta, "rb");
  uint8_t *b;
  long t;
  if (!f) { fprintf(stderr, "no se puede abrir %s\n", ruta); exit(2); }
  fseek(f, 0, SEEK_END); t = ftell(f); fseek(f, 0, SEEK_SET);
  b = malloc((size_t)t + 1);
  if (!b || fread(b, 1, (size_t)t, f) != (size_t)t) { fprintf(stderr, "lectura fallida %s\n", ruta); exit(2); }
  fclose(f);
  *n = (size_t)t;
  return b;
}

/* Copia los segmentos del archivo a memoria como lo haría dyld; devuelve la cabecera «cargada». */
static uint8_t *cargar(const uint8_t *archivo, size_t n, size_t relleno, uint8_t **bloque) {
  uint32_t ncmds = pocket_leer32(archivo + 16), off = 28, i, base_vm = 0, fin_vm = 0;
  int primero = 1;
  for (i = 0; i < ncmds; i += 1) {
    uint32_t cmd = pocket_leer32(archivo + off), size = pocket_leer32(archivo + off + 4);
    if (cmd == POCKET_LC_SEGMENT && pocket_leer32(archivo + off + 36) > 0) {
      uint32_t vm = pocket_leer32(archivo + off + 24), vs = pocket_leer32(archivo + off + 28);
      if (primero || vm < base_vm) base_vm = vm;
      if (vm + vs > fin_vm) fin_vm = vm + vs;
      primero = 0;
    }
    off += size;
  }
  *bloque = calloc(1, relleno + (fin_vm - base_vm));
  if (!*bloque) exit(2);
  uint8_t *cabecera = *bloque + relleno;
  off = 28;
  for (i = 0; i < ncmds; i += 1) {
    uint32_t cmd = pocket_leer32(archivo + off), size = pocket_leer32(archivo + off + 4);
    if (cmd == POCKET_LC_SEGMENT) {
      uint32_t vm = pocket_leer32(archivo + off + 24), fo = pocket_leer32(archivo + off + 32), fs = pocket_leer32(archivo + off + 36);
      if (fs > 0) {
        if ((size_t)fo + fs > n) { fprintf(stderr, "segmento fuera del archivo\n"); exit(2); }
        memcpy(cabecera + (vm - base_vm), archivo + fo, fs);
      }
    }
    off += size;
  }
  return cabecera;
}

static int comprobar(const char *nombre, const uint8_t *cabecera, const char *sect, const uint8_t *esperado, size_t n_esperado) {
  pocket_seccion s;
  int r = pocket_buscar_seccion(cabecera, "__DATA", sect, &s);
  if (r != POCKET_SECCION_OK) { printf("FALLO %s %s: %s\n", nombre, sect, pocket_error_seccion(r)); return 1; }
  if (s.tamano != n_esperado || memcmp(s.datos, esperado, n_esperado) != 0) { printf("FALLO %s %s: los bytes no son los del archivo de entrada\n", nombre, sect); return 1; }
  if (s.desplazamiento != (uintptr_t)cabecera - s.vmaddr_text) { printf("FALLO %s: desplazamiento\n", nombre); return 1; }
  if ((uintptr_t)s.direccion_archivo == (uintptr_t)s.datos) { printf("FALLO %s: la dirección sin desplazar coincide (la prueba no distingue)\n", nombre); return 1; }
  printf("OK %s %s: %zu bytes; getsectdata() daría 0x%x, la real es base+0x%lx (desplazamiento 0x%lx)\n", nombre, sect, s.tamano,
    s.direccion_archivo, (unsigned long)(s.datos - cabecera), (unsigned long)s.desplazamiento);
  return 0;
}

int main(int argc, char **argv) {
  size_t n_exe, n_js, n_pak, nul = 0;
  uint8_t *exe, *js, *pak, *b1, *b2;
  int fallos = 0;
  if (argc != 4) { fprintf(stderr, "uso: %s <ejecutable armv7> <app.js.bin> <app.pak>\n", argv[0]); return 2; }
  exe = leer(argv[1], &n_exe); js = leer(argv[2], &n_js); pak = leer(argv[3], &n_pak);
  if (n_exe < 28 || pocket_leer32(exe) != POCKET_MH_MAGIC || pocket_leer32(exe + 4) != 12u) { printf("FALLO: no es un Mach-O armv7 de 32 bits\n"); return 1; }
  /* Dos cargas con desplazamientos distintos (4 KiB y 1 MiB + 12 KiB de relleno delante). */
  const uint8_t *c1 = cargar(exe, n_exe, 4096, &b1);
  const uint8_t *c2 = cargar(exe, n_exe, 0x100000 + 3 * 4096, &b2);
  fallos += comprobar("carga1", c1, "__pocket_js", js, n_js);
  fallos += comprobar("carga1", c1, "__pocket_pak", pak, n_pak);
  fallos += comprobar("carga2", c2, "__pocket_js", js, n_js);
  fallos += comprobar("carga2", c2, "__pocket_pak", pak, n_pak);
  if (pocket_comprobar_js(js, n_js, &nul) < 0) { printf("FALLO: app.js.bin tiene un NUL interior en %zu\n", nul); fallos += 1; }
  else printf("OK pocket_comprobar_js: %zu bytes sin NUL interior\n", n_js - 1);
  {
    pocket_seccion s;
    if (pocket_buscar_seccion(c1, "__DATA", "__no_existe", &s) != POCKET_SECCION_NO_ENCONTRADA) { printf("FALLO: sección inexistente\n"); fallos += 1; }
    if (pocket_buscar_seccion(js, "__DATA", "__pocket_js", &s) != POCKET_SECCION_NO_ES_MACHO32) { printf("FALLO: texto aceptado como Mach-O\n"); fallos += 1; }
  }
  if (fallos) { printf("prueba_arranque: %d fallos\n", fallos); return 1; }
  printf("prueba_arranque: todo OK\n");
  return 0;
}
