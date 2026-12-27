FROM python:3.14-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY . .
RUN python entrainer_modele.py
ENV IA_HOTE=0.0.0.0
EXPOSE 8090
CMD ["python", "service.py"]
