FROM python:3.12-slim
WORKDIR /srv/tiis
COPY requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt
COPY tiis ./tiis
RUN mkdir -p /srv/data
ENV TIIS_DATABASE_PATH=/srv/data/tiis.db
EXPOSE 8000
CMD ["uvicorn", "tiis.api:app", "--host", "0.0.0.0", "--port", "8000"]
