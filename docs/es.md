# Pura

Difusores de aroma Pura: intensidad, luz nocturna y nivel de recarga

## Instalación

1. En Gladys, abra **Integraciones** y luego la tienda de integraciones externas.
2. Busque **Pura** y haga clic en **Instalar**.
3. Espere a que arranque el contenedor: la integración aparece en la lista.

## Configuración

Los difusores Pura no tienen API local: Gladys los controla a través de la **nube de Pura**, con la cuenta de la app Pura.

1. Abra la pestaña **Configuración** e introduzca el **correo** y la **contraseña** de su cuenta Pura. Se quedan en Gladys y solo se envían a Pura.
2. Opcional: **Umbral de recarga baja (%)**, el nivel en el que se activa el disparador _Recarga baja_ (15 por defecto).
3. Guarde: el estado indica si Pura aceptó el inicio de sesión. Después abra la pestaña **Descubrimiento** y añada sus difusores.

## Uso

Cada difusor (Home, Plus, Mini, Luxe) se convierte en un dispositivo con:

- **Difusión**: encender arranca el primer frasco cargado, apagar lo detiene todo;
- **Intensidad** (0 a 10): 0 detiene, 1 a 10 ajusta el frasco en marcha;
- **Luz nocturna** y su **brillo** (modelos con luz nocturna);
- **Nivel de recarga** de cada frasco cargado, en %.

Los valores se actualizan cada minuto. Los difusores Pura Car funcionan solo por Bluetooth y no son compatibles.

## Escenas y paneles

- **Disparador** _Recarga baja_: se activa una vez cuando un frasco llega al umbral. Filtro por difusor; variables: nombre, ranura, aroma, restante en %.
- **Acciones** _Ajustar la intensidad de difusión_ (0 = apagar, 1 a 10), _Detener un difusor_ y _Controlar la luz nocturna_ (encendida/apagada, brillo opcional de 1 a 10). Cada una devuelve `success`: falso si no hay frasco o luz nocturna.
- **Widget** _Difusores Pura_: estado de cada difusor, mosaicos de intensidad y nivel en directo y un botón **Detener todo**.

## Ayuda

¿Una pregunta o un problema? Pregunte en el [foro de la comunidad de Gladys](https://community.gladysassistant.com) o abra una incidencia en el [repositorio de GitHub](https://github.com/gboulvin/gladys-pura/issues).
