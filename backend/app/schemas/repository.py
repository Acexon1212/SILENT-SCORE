"""Validated request models for owner-initiated repository work."""
from pydantic import BaseModel, ConfigDict, Field


class RepositoryPatchFile(BaseModel):
    model_config = ConfigDict(extra="forbid")

    path: str = Field(min_length=1, max_length=240)
    content: str = Field(min_length=1, max_length=65_536)


class CreateRepositoryPullRequestRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    title: str = Field(min_length=1, max_length=120)
    summary: str = Field(min_length=1, max_length=12_000)
    files: list[RepositoryPatchFile] = Field(min_length=1, max_length=20)
