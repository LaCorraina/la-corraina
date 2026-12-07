# Activar el pago con tarjeta y Bizum

La tienda ya está programada para cobrar con tarjeta y Bizum a través de Redsys. Solo faltan los datos del banco.
En el panel, **Pagos y envío → Pasarela Redsys** muestra en todo momento qué falta.

## 1. Pedir al banco

- TPV virtual Redsys para comercio electrónico.
- Bizum para comercio online, activado en ese terminal.
- Que la **notificación online** esté activada por HTTP y acepte la dirección que envía la tienda en cada pago.
  Es la «Dirección de notificación online» que aparece en el panel (botón «Copiar»).

El banco entrega:

| Dato | Ejemplo |
|---|---|
| Nº de comercio (FUC) | 9 cifras |
| Nº de terminal | normalmente 1 |
| Clave secreta SHA-256 | una para el entorno real; a veces otra distinta para pruebas |
| Terminal de Bizum | solo si lo dan aparte |

## 2. Guardar los datos en Supabase

Supabase → proyecto *la-corraina* → **Edge Functions → Secrets** → *Add new secret*.
Los nombres tienen que ser exactamente estos:

| Nombre | Valor | ¿Obligatorio? |
|---|---|---|
| `REDSYS_FUC` | Nº de comercio | Sí |
| `REDSYS_TERMINAL` | Nº de terminal | Solo si no es el 1 |
| `REDSYS_KEY` | Clave SHA-256 del entorno real | Sí |
| `REDSYS_KEY_TEST` | Clave SHA-256 de pruebas | Solo si el banco da una distinta |
| `REDSYS_BIZUM_TERMINAL` | Terminal de Bizum | Solo si el banco lo da aparte |
| `REDSYS_BIZUM_KEY` | Clave de ese terminal | Solo si es distinta |

Las claves no se ven nunca en la tienda ni en el repositorio. No hace falta volver a publicar nada al guardarlas.

## 3. Probar (modo pruebas)

1. En **Pagos y envío** pulsa «Comprobar de nuevo»: debe decir «Lista para cobrar en modo pruebas».
2. Deja el modo en **Pruebas (no se cobra)** y activa Tarjeta y/o Bizum. Guarda.
3. Haz un pedido desde la tienda con los datos de prueba que dé el banco.
4. Comprueba que el pedido pasa solo a «Pendiente de preparación», que en **Historial** aparece «Pago confirmado» y que llega el correo.
5. Prueba también a cancelar un pago: en Historial queda «Pago no completado» y el pedido sigue pendiente de pago.

## 4. Empezar a cobrar (modo real)

1. Comprueba que `REDSYS_KEY` es la clave **real**.
2. En **Pagos y envío** cambia el modo a **Real (se cobra)** y guarda. Pedirá confirmación.
3. Haz un pago real pequeño y devuélvelo desde el panel de Redsys (canales.redsys.es).

## Seguridad que ya hace la tienda

- Comprueba la firma de cada aviso de Redsys; si no coincide, lo ignora.
- Comprueba que el importe cobrado es el del pedido; si no, no lo marca como cobrado y avisa por correo a la tienda.
- No deja activar un pago si faltan los datos del modo elegido.
