<div align="center">

<img src="banner.gif" alt="Emblema PNP con estética hacker" width="440">

# 🛡️ PNP CYBER BOT 🛡️

<img src="https://readme-typing-svg.demolab.com?font=Fira+Code&weight=600&size=20&duration=3000&pause=800&color=00FF41&center=true&vCenter=true&width=500&lines=%3E+Iniciando+sistema...;%3E+Acceso+autorizado;%3E+Dios%2C+Patria+y+Ley" alt="Iniciando sistema. Acceso autorizado. Dios, Patria y Ley">

![Node.js](https://img.shields.io/badge/Node.js-20%2B-0B5D1E?style=for-the-badge&logo=nodedotjs&logoColor=white)
![Baileys](https://img.shields.io/badge/Baileys-7.x-D4AF37?style=for-the-badge&logo=whatsapp&logoColor=black)
![MongoDB](https://img.shields.io/badge/MongoDB-Sesión-0B5D1E?style=for-the-badge&logo=mongodb&logoColor=white)
![Render](https://img.shields.io/badge/Deploy-Render-000000?style=for-the-badge&logo=render&logoColor=white)

</div>

---

## 💻 Terminal

```console
root@pnp-cyber:~$ ./iniciar.sh
[✔] Cargando módulos
[✔] Conectando a MongoDB
[✔] Verificando sesión de WhatsApp
[✔] Sistema operativo. Bienvenido, agente.
```

## 📋 Sobre el proyecto

Bot de WhatsApp desarrollado en **Node.js** con **Baileys**, con temática policial peruana. Integra cultura, sistema de puntos y menús interactivos, y guarda la sesión en MongoDB para conservarla entre reinicios.

## 🗂️ Arquitectura

| Módulo | Función |
|:--|:--|
| `index.js` | Arranque y conexión con WhatsApp |
| `handler.js` | Procesamiento de mensajes y comandos |
| `config.js` | Configuración general |
| `botones.js` | Menús y botones interactivos |
| `cultura.js` | Módulo de cultura |
| `puntos.js` | Sistema de puntos |
| `mongoAuth.js` | Sesión almacenada en MongoDB |
| `plugins/` | Prácticas, personalidad y reto psicométrico |

Los bancos de práctica están en `datos/`. El comando `.reto` usa la base
`SOSI-CODEX` y sus colecciones `practica_paginas`, `practica_preguntas` y
`practica_usuarios`, compatibles con el bot anterior.

## 🚀 Despliegue en Render

1. Crea un **Web Service** y conecta este repositorio.
2. **Build Command:** `npm install`
3. **Start Command:** `node index.js`
4. En **Environment**, agrega la variable `MONGODB_URI`.
5. Revisa los **Logs** y vincula tu WhatsApp.

## 🔐 Protocolo de seguridad

- Nunca subas claves, tokens ni la URI de MongoDB al repositorio.
- Guarda los datos sensibles en las variables de entorno.
- Usa un número secundario para el bot.

## ⚠️ Aviso

Proyecto independiente. **No es un producto oficial ni está afiliado a la Policía Nacional del Perú ni a WhatsApp.**

---

<div align="center">

**Desarrollador:** Por

*Honor, disciplina y código.*

<img src="https://capsule-render.vercel.app/api?type=waving&color=0:000000,50:0B5D1E,100:D4AF37&height=100&section=footer" alt="" width="100%">

</div>
