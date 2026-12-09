# E-PACK ASP.NET Core Mock API

This folder now contains a runnable ASP.NET Core mock API. It uses an in-memory static RFQ list; it does not use SQL Server, EF Core, authentication, or persistent storage.

## Layout

```text
backend/
  Contracts/
    ChatDto.cs
    RfqDto.cs
  Controllers/
    ChatController.example.cs
    RfqController.cs
  Properties/
    launchSettings.json
  Services/
    MockChatResponder.cs
  EPack.Api.csproj
  Program.cs
```

The API exposes:

- `POST /api/chat` using `ChatRequest` and `ChatResponse`.
- `GET /api/rfqs` returning the in-memory RFQ list.
- `POST /api/rfqs` adding a validated RFQ to that list.

`ChatController.example.cs` retains the example filename, but is compiled by `EPack.Api.csproj`; `MockChatResponder` is registered by `Program.cs` and returns a fixed demo response. The RFQ seed and new RFQs disappear when the process restarts.

## Run locally

Install the .NET 9 SDK, trust the local HTTPS development certificate if prompted, then run:

```powershell
dotnet dev-certs https --trust
dotnet run --project backend/EPack.Api.csproj
```

The launch profile listens on `https://localhost:7001` and `http://localhost:5000`. The frontend example config uses `https://localhost:7001/api`.

## CORS and frontend config

`Program.cs` allows the local Live Server origins `http://localhost:5500` and `http://127.0.0.1:5500`, plus the GitHub Pages origin `https://lvtnz98.github.io`. Change the allow-list to the exact origin(s) where the frontend is hosted.

Copy `frontend/js/config.example.js` to `frontend/js/config.js`. Set `ENABLE_REAL_RFQ_API` to `true` to use the RFQ endpoints and `USE_ASPNET_BACKEND` to `true` to use the chat endpoint. Each switch is independent. If the RFQ service cannot reach the API, it reports the fallback and uses its browser `localStorage` mock.

Never put an AI provider key in frontend JavaScript. The current mock responder does not need a key. For a future real provider integration, use .NET User Secrets locally and environment variables or a managed secret store in deployment. `.gitignore` excludes `frontend/js/config.js`, local settings, and .NET build directories.
