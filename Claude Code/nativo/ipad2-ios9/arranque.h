/*
 * Arranque del fork ipad2-ios9: localizar el guest embebido y comprobarlo ANTES de pasarlo a Rust.
 *
 * Por qué existe (N4d, 2026-11-08): el host del iPod lee __DATA,__pocket_js y __pocket_pak con
 * getsectdata(), que devuelve la dirección ESCRITA en el Mach-O, sin el desplazamiento de ASLR. El iPod
 * enlaza con -no_pie (sin desplazamiento) y funciona. Este fork enlaza con -pie: en el iPad la imagen se
 * carga desplazada y la dirección sin desplazar cae dentro de la propia imagen (memoria legible, otro
 * contenido). Rust recibía bytes que no son el guest y pocket_native_program_create_profile devolvía NULL
 * («PocketJS program allocation or configuration failed»).
 *
 * pocket_buscar_seccion hace lo que getsectiondata(): recorre los load commands de la cabecera YA CARGADA
 * (&_mh_execute_header, que el enlazador define y dyld desplaza), calcula el desplazamiento con __TEXT y
 * devuelve la dirección real. No usa ningún símbolo nuevo del SDK.
 *
 * Sin dependencias (ni libc): lo compila runtime.c para armv7 y, en el Mac, nativo/ipad2-ios9/pruebas/
 * prueba_arranque.c con el clang del sistema contra el binario armv7 real enlazado.
 */
#ifndef POCKET_IPAD2_ARRANQUE_H
#define POCKET_IPAD2_ARRANQUE_H

#include <stddef.h>
#include <stdint.h>

#define POCKET_MH_MAGIC 0xfeedfaceu
#define POCKET_LC_SEGMENT 0x1u

enum {
  POCKET_SECCION_OK = 0,
  POCKET_SECCION_SIN_CABECERA = 1,
  POCKET_SECCION_NO_ES_MACHO32 = 2,
  POCKET_SECCION_COMANDOS_ROTOS = 3,
  POCKET_SECCION_SIN_TEXT = 4,
  POCKET_SECCION_NO_ENCONTRADA = 5,
  POCKET_SECCION_FUERA_DEL_SEGMENTO = 6
};

typedef struct pocket_seccion {
  const uint8_t *datos;   /* dirección real en memoria (con desplazamiento) */
  size_t tamano;
  uint32_t direccion_archivo; /* la que devolvería getsectdata() */
  uint32_t vmaddr_text;
  uintptr_t desplazamiento;   /* cabecera cargada - vmaddr de __TEXT (aritmética módulo 2^n) */
} pocket_seccion;

static inline uint32_t pocket_leer32(const uint8_t *p) {
  return (uint32_t)p[0] | ((uint32_t)p[1] << 8) | ((uint32_t)p[2] << 16) | ((uint32_t)p[3] << 24);
}

static inline int pocket_nombre16(const uint8_t *campo, const char *nombre) {
  int i;
  for (i = 0; i < 16; i += 1) {
    if (campo[i] != (uint8_t)nombre[i]) return 0;
    if (nombre[i] == '\0') return 1;
  }
  return nombre[16] == '\0';
}

static inline const char *pocket_error_seccion(int codigo) {
  switch (codigo) {
    case POCKET_SECCION_OK: return "ok";
    case POCKET_SECCION_SIN_CABECERA: return "no mach header";
    case POCKET_SECCION_NO_ES_MACHO32: return "header is not a 32-bit Mach-O";
    case POCKET_SECCION_COMANDOS_ROTOS: return "load commands out of bounds";
    case POCKET_SECCION_SIN_TEXT: return "no __TEXT segment at file offset 0";
    case POCKET_SECCION_NO_ENCONTRADA: return "section not found";
    case POCKET_SECCION_FUERA_DEL_SEGMENTO: return "section outside its segment";
    default: return "unknown section error";
  }
}

/* cabecera: la mach_header del ejecutable tal como está en memoria. */
static inline int pocket_buscar_seccion(const uint8_t *cabecera, const char *segmento, const char *seccion, pocket_seccion *out) {
  uint32_t ncmds, sizeofcmds, i, off = 28;
  uint32_t vmaddr_text = 0;
  int hay_text = 0;
  if (out == NULL) return POCKET_SECCION_SIN_CABECERA;
  out->datos = NULL; out->tamano = 0; out->direccion_archivo = 0; out->vmaddr_text = 0; out->desplazamiento = 0;
  if (cabecera == NULL) return POCKET_SECCION_SIN_CABECERA;
  if (pocket_leer32(cabecera) != POCKET_MH_MAGIC) return POCKET_SECCION_NO_ES_MACHO32;
  ncmds = pocket_leer32(cabecera + 16);
  sizeofcmds = pocket_leer32(cabecera + 20);
  if (sizeofcmds > 0x100000u) return POCKET_SECCION_COMANDOS_ROTOS;
  /* Primera pasada: __TEXT (fileoff 0) da el vmaddr al que corresponde la cabecera. */
  for (i = 0; i < ncmds; i += 1) {
    uint32_t cmd, size;
    if (off + 8 > 28 + sizeofcmds) return POCKET_SECCION_COMANDOS_ROTOS;
    cmd = pocket_leer32(cabecera + off);
    size = pocket_leer32(cabecera + off + 4);
    if (size < 8 || off + size > 28 + sizeofcmds) return POCKET_SECCION_COMANDOS_ROTOS;
    if (cmd == POCKET_LC_SEGMENT && size >= 56 && pocket_nombre16(cabecera + off + 8, "__TEXT") && pocket_leer32(cabecera + off + 32) == 0) {
      vmaddr_text = pocket_leer32(cabecera + off + 24);
      hay_text = 1;
    }
    off += size;
  }
  if (!hay_text) return POCKET_SECCION_SIN_TEXT;
  out->vmaddr_text = vmaddr_text;
  out->desplazamiento = (uintptr_t)cabecera - (uintptr_t)vmaddr_text;
  off = 28;
  for (i = 0; i < ncmds; i += 1) {
    uint32_t cmd = pocket_leer32(cabecera + off), size = pocket_leer32(cabecera + off + 4);
    if (cmd == POCKET_LC_SEGMENT && size >= 56 && pocket_nombre16(cabecera + off + 8, segmento)) {
      uint32_t vmaddr = pocket_leer32(cabecera + off + 24), vmsize = pocket_leer32(cabecera + off + 28);
      uint32_t nsects = pocket_leer32(cabecera + off + 48), s;
      if (nsects > (size - 56u) / 68u) return POCKET_SECCION_COMANDOS_ROTOS;
      for (s = 0; s < nsects; s += 1) {
        const uint8_t *sec = cabecera + off + 56 + s * 68;
        if (pocket_nombre16(sec, seccion) && pocket_nombre16(sec + 16, segmento)) {
          uint32_t addr = pocket_leer32(sec + 32), tam = pocket_leer32(sec + 36);
          if (addr < vmaddr || tam > vmsize || addr - vmaddr > vmsize - tam || addr < vmaddr_text) return POCKET_SECCION_FUERA_DEL_SEGMENTO;
          out->direccion_archivo = addr;
          out->tamano = tam;
          out->datos = cabecera + (addr - vmaddr_text);
          return POCKET_SECCION_OK;
        }
      }
    }
    off += size;
  }
  return POCKET_SECCION_NO_ENCONTRADA;
}

/*
 * El JavaScript embebido termina en un NUL que añade el empaquetado; dentro no puede haber otro
 * (pocket_package::embedded::encode lo rechaza con InvalidJavaScript). Devuelve la longitud sin el NUL
 * final, o -1 y en *nul la posición del primer NUL interior.
 */
static inline long pocket_comprobar_js(const uint8_t *js, size_t tamano, size_t *nul) {
  size_t i, n = tamano;
  if (js == NULL || tamano == 0) return -1;
  if (js[n - 1] == 0) n -= 1;
  if (n == 0) return -1;
  for (i = 0; i < n; i += 1) {
    if (js[i] == 0) { if (nul) *nul = i; return -1; }
  }
  return (long)n;
}

#endif
