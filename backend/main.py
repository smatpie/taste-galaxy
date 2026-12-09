from contextlib import asynccontextmanager
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from backend.store import GalaxyStore

store: GalaxyStore | None = None


@asynccontextmanager
async def lifespan(_: FastAPI):
    global store
    store = GalaxyStore()
    yield


app = FastAPI(title="3D Taste Galaxy API", version="0.1.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


class SearchRequest(BaseModel):
    query: str | None = None
    positive_ids: list[int] = Field(default_factory=list)
    negative_ids: list[int] = Field(default_factory=list)
    top_k: int = Field(default=12, ge=1, le=50)


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.get("/api/galaxy")
def get_galaxy() -> dict:
    assert store is not None
    return {"count": len(store.items), "items": store.get_galaxy()}


@app.post("/api/search")
def search_galaxy(req: SearchRequest) -> dict:
    assert store is not None
    results = store.search(
        query=req.query,
        positive_ids=req.positive_ids,
        negative_ids=req.negative_ids,
        top_k=req.top_k,
    )
    return {"count": len(results), "results": results}


@app.get("/api/title/{title_id}/neighbors")
def get_neighbors(title_id: int, top_k: int = 10) -> dict:
    assert store is not None
    data = store.neighbors(title_id, top_k=top_k)
    if data is None:
        raise HTTPException(status_code=404, detail="Title not found")
    return data
